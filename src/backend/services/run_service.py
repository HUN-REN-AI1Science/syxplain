"""
Run service for managing analysis runs.

Encapsulates business logic for creating, querying,
and managing analysis runs.
"""

import logging
from collections import Counter
from datetime import datetime
from typing import Any
from uuid import UUID

from backend.core.config import get_settings
from backend.core.constants import STANDARD_ANALYSIS, RunStatus
from backend.core.exceptions import (
    ConfigurationError,
    EntityNotFoundError,
    TooManyActiveRunsError,
    ValidationError,
)
from backend.infrastructure.database.models import Run
from backend.infrastructure.monitoring.llm_costs import add_up_usage
from backend.infrastructure.slurm import get_slurm_backend
from backend.repositories.artifact_repository import ArtifactRepository
from backend.repositories.file_repository import FileRepository
from backend.repositories.run_repository import (
    PaginatedResult,
    PaginationParams,
    RunFilters,
    RunRepository,
)
from backend.services.file_service import FileService, get_file_service
from backend.utils import parse_uuid, to_naive_utc
from backend.utils.url_safety import UnsafeUrlError, ensure_public_http_url
from backend.utils.user_llm import UserLLM

logger = logging.getLogger(__name__)


class RunService:
    """
    Service for run management operations.

    Coordinates between repositories and handles
    business logic for analysis runs.
    """

    def __init__(
        self,
        run_repo: RunRepository,
        file_repo: FileRepository,
        artifact_repo: ArtifactRepository,
        file_service: FileService | None = None,
    ):
        self.run_repo = run_repo
        self.file_repo = file_repo
        self.artifact_repo = artifact_repo
        self.file_service = file_service or get_file_service()
        self.settings = get_settings()

    def get_run_for_user(self, run_id: str, user_id: str) -> Run:
        """
        Get a run belonging to a specific user.

        Args:
            run_id: The run UUID as string
            user_id: The user UUID as string

        Returns:
            The run entity

        Raises:
            EntityNotFoundError: If run not found or not owned by user
        """
        run = self.run_repo.get_by_id_for_user(parse_uuid(run_id), parse_uuid(user_id))
        if not run:
            raise EntityNotFoundError("Run", run_id)
        return run

    def get_run_status(self, run_id: str, user_id: str) -> dict[str, Any]:
        """
        Get run status and details.

        Args:
            run_id: The run UUID as string
            user_id: The user UUID as string

        Returns:
            Status dictionary
        """
        run = self.get_run_for_user(run_id, user_id)
        pd = run.problem_description or {}
        return {
            "status": run.status,
            "progress": run.progress or 0,
            "error": run.error,
            "results": run.results,
            "public_share_token": run.public_share_token,
            "start_time": run.start_time,
            "finish_time": run.finish_time,
            "target_variable": pd.get("target_variable"),
        }

    def list_runs(
        self,
        user_id: str,
        page: int = 1,
        page_size: int = 10,
        sort_field: str = "created_at",
        sort_order: str = "desc",
        status: str | None = None,
        search: str | None = None,
    ) -> PaginatedResult:
        """
        List runs for a user with filtering and pagination.

        Args:
            user_id: The user UUID as string
            page: Page number (1-indexed)
            page_size: Items per page
            sort_field: Field to sort by
            sort_order: Sort direction ('asc' or 'desc')
            status: Optional status filter
            search: Optional search query

        Returns:
            PaginatedResult with runs
        """
        filters = RunFilters(status=status, search=search)
        pagination = PaginationParams(
            page=page, page_size=page_size, sort_field=sort_field, sort_order=sort_order
        )

        return self.run_repo.get_user_runs(parse_uuid(user_id), filters, pagination)

    def usage_report(
        self, user_id: str, since: datetime | None = None, until: datetime | None = None
    ) -> dict[str, Any]:
        """
        LLM token usage and cost of a user's runs created in [since, until): the totals,
        per model, and how many runs (by status) they come from.
        """
        since, until = to_naive_utc(since), to_naive_utc(until)
        if since and until and until <= since:
            raise ValidationError("'until' must be later than 'since'", field="until")
        rows = self.run_repo.get_usage_rows(parse_uuid(user_id), since, until)
        return {
            "since": since,
            "until": until,
            "runs": len(rows),
            "runs_by_status": dict(Counter(status for status, _ in rows)),
        } | add_up_usage([usage for _, usage in rows])

    def get_run_details(self, run_id: str, user_id: str) -> dict[str, Any]:
        """
        Get comprehensive run details including file metadata.

        Args:
            run_id: The run UUID as string
            user_id: The user UUID as string

        Returns:
            Detailed run information
        """
        run = self.get_run_for_user(run_id, user_id)

        # Get associated file metadata
        csv_metadata = None
        db_file = self.file_repo.get_latest_by_filename(run.csv_filename, UUID(user_id))

        if db_file:
            csv_metadata = self.file_service.get_csv_metadata(db_file.content, db_file.filename)

        return {
            "id": str(run.id),
            "status": run.status,
            "created_at": run.created_at.isoformat() if run.created_at else None,
            "start_time": run.start_time.isoformat() if run.start_time else None,
            "finish_time": run.finish_time.isoformat() if run.finish_time else None,
            "problem_description": run.problem_description,
            "csv_filename": run.csv_filename,
            "csv_metadata": csv_metadata,
            "analysis_type": run.analysis_type or STANDARD_ANALYSIS,
            "error": run.error,
        }

    def validate_run_request(
        self,
        csv_filename: str,
        target_variable: str,
        features: dict[str, str],
        user_id: str,
        has_server_keys_access: bool = True,
        user_llm: UserLLM | None = None,
    ) -> None:
        """
        Validate a run request before starting. Blocking (file parsing, DNS): call it
        from a worker thread in async code.

        Args:
            csv_filename: Name of the uploaded file
            target_variable: Target column name
            features: Dictionary of feature columns
            user_id: User UUID as string
            has_server_keys_access: Whether user has server-key permission
            user_llm: The user's own LLM settings (users without server-key access)

        Raises:
            EntityNotFoundError: If file not found
            ValidationError: If configuration is invalid
            ConfigurationError: If server configuration is missing
        """
        self.check_can_start(user_id, has_server_keys_access, user_llm)

        # Verify file exists and belongs to user
        db_file = self.file_repo.get_latest_by_filename(csv_filename, parse_uuid(user_id))
        if not db_file:
            raise EntityNotFoundError("File", csv_filename)

        # Validate columns exist
        df = self.file_service.parse_dataframe(db_file.content, csv_filename)
        self.file_service.validate_columns_exist(df, target_variable, features)

    def check_can_start(
        self, user_id: str, has_server_keys_access: bool, user_llm: UserLLM | None = None
    ) -> None:
        """
        The checks of a new run that do not depend on its dataset: an LLM to use and
        room under the account's limit of active runs. Blocking (DNS, database).
        """
        self.validate_llm_access(has_server_keys_access, user_llm)
        self.check_active_run_limit(user_id)

    def validate_llm_access(
        self, has_server_keys_access: bool, user_llm: UserLLM | None = None
    ) -> None:
        """
        Check that the run has an LLM to use: the server keys, or the user's own.
        Blocking (DNS lookup of a user's endpoint).

        Raises:
            ValidationError: If the user's own key or endpoint is missing or unsafe
            ConfigurationError: If the server keys are not configured
        """
        # Check API key availability based on permissions
        if has_server_keys_access:
            # User uses server keys - check server configuration
            if not self.settings.llm.openai_api_key:
                raise ConfigurationError(
                    "OPENAI_API_KEY not set on server", config_key="OPENAI_API_KEY"
                )
        else:
            # User must provide their own API key (Gemini or an OpenAI-compatible endpoint)
            if not user_llm or not user_llm.api_key:
                raise ValidationError(
                    "API key required. Please provide your Google Gemini or "
                    "OpenAI-compatible API key.",
                    field="user_api_keys",
                )
            # The backend will call the user's endpoint: never a private or local address
            if user_llm.api_base:
                try:
                    ensure_public_http_url(user_llm.api_base)
                except UnsafeUrlError as e:
                    raise ValidationError(str(e), field="user_api_keys")

    def check_active_run_limit(self, user_id: str) -> None:
        """
        Refuse a new run when the account already has MAX_ACTIVE_RUNS_PER_USER
        pending or running analyses.

        Raises:
            TooManyActiveRunsError: If the limit is reached
        """
        limit = self.settings.analysis.max_active_runs_per_user
        if limit <= 0:
            return
        active = self.run_repo.count_active_for_user(parse_uuid(user_id))
        if active >= limit:
            raise TooManyActiveRunsError(active=active, limit=limit)

    async def cancel_run(self, run_id: str, user_id: str) -> bool:
        """
        Cancel a running analysis.

        - Cancels Slurm jobs if running
        - Updates database status to 'cancelled'
        - Idempotent: returns success if already complete/failed

        Args:
            run_id: The run UUID as string
            user_id: The user UUID as string

        Returns:
            True if cancellation was successful

        Raises:
            EntityNotFoundError: If run not found or not owned by user
        """
        run = self.run_repo.get_by_id_for_user(parse_uuid(run_id), parse_uuid(user_id))
        if not run:
            raise EntityNotFoundError("Run", run_id)

        # Already in terminal state - return success (idempotent)
        if RunStatus.is_terminal(run.status):
            logger.info(f"Run {run_id} already in terminal state: {run.status}")
            return True

        # Cancel Slurm jobs if they exist
        if run.slurm_job_ids:
            backend = get_slurm_backend()
            for job_type, job_id in run.slurm_job_ids.items():
                try:
                    await backend.cancel_task(job_id)
                    logger.info(f"Cancelled {job_type}: {job_id}")
                except Exception as e:
                    logger.warning(f"Failed to cancel {job_type} {job_id}: {e}")

        # Update status in database and broadcast via SSE
        from backend.services.analysis_service import update_run_status

        update_run_status(run_id, status=RunStatus.CANCELLED, error="Analysis cancelled by user")

        # Stop the orchestrator right away (it would otherwise notice within ~10 s) so it
        # stops the agent and cancels any search it launched after the job ids above.
        from backend.services.analysis_service import _running_tasks

        task = _running_tasks.get(run_id)
        if task is not None and not task.done():
            task.cancel()

        logger.info(f"User {user_id} cancelled run {run_id}")
        return True

    def delete_run(self, run_id: str, user_id: str) -> None:
        """
        Delete a run and all associated data.

        Args:
            run_id: The run UUID as string
            user_id: The user UUID as string

        Raises:
            EntityNotFoundError: If run not found
        """
        run = self.get_run_for_user(run_id, user_id)

        # Delete artifacts first (cascade should handle this, but be explicit)
        self.artifact_repo.delete_for_run(parse_uuid(run_id))

        # Delete the run
        self.run_repo.delete_entity(run)

        logger.info(f"User {user_id} deleted run {run_id}")

    def get_artifact(self, run_id: str, filename: str, user_id: str):
        """
        Get an artifact file for download.

        Args:
            run_id: The run UUID as string
            filename: The artifact filename
            user_id: The user UUID as string

        Returns:
            The artifact entity

        Raises:
            EntityNotFoundError: If run or artifact not found
        """
        # Verify run belongs to user
        self.get_run_for_user(run_id, user_id)

        artifact = self.artifact_repo.get_by_run_and_filename(parse_uuid(run_id), filename)
        if not artifact:
            raise EntityNotFoundError("File", filename)

        return artifact

    def get_original_file(self, run_id: str, user_id: str):
        """
        Get the original uploaded file for a run.

        Args:
            run_id: The run UUID as string
            user_id: The user UUID as string

        Returns:
            The file entity

        Raises:
            EntityNotFoundError: If run or file not found
        """
        run = self.get_run_for_user(run_id, user_id)

        db_file = self.file_repo.get_latest_by_filename(run.csv_filename, parse_uuid(user_id))
        if not db_file:
            raise EntityNotFoundError("CSV file", run.csv_filename)

        return db_file
