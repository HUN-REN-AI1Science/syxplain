"""Add usage column to runs

Revision ID: 003_add_run_usage
Revises: 002_add_api_keys
Create Date: 2026-12-02

The LLM token usage and cost of a run, stored for every outcome (completed, failed,
cancelled). Completed runs from before kept it inside results; it is copied over.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

# revision identifiers, used by Alembic.
revision: str = "003_add_run_usage"
down_revision: str | None = "002_add_api_keys"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("runs", sa.Column("usage", JSONB(), nullable=True))
    op.execute(
        "UPDATE runs SET usage = results->'usage' WHERE jsonb_typeof(results->'usage') = 'object'"
    )


def downgrade() -> None:
    op.drop_column("runs", "usage")
