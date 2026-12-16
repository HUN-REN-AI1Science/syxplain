"""One slurmrestd API version across the backend, the dev emulator and the compose file."""

import re
from pathlib import Path

from backend.infrastructure.slurm.client import API_VERSION
from backend.services import system_monitor_service
from backend.services.system_monitor_service import SystemMonitorService

REPO = Path(__file__).resolve().parents[3]
VERSION = re.compile(r"v0\.0\.\d+")


def test_emulator_and_compose_use_the_backend_api_version():
    for name in ("dev/mock_slurmrestd.py", "docker-compose.yml"):
        assert set(VERSION.findall((REPO / name).read_text())) == {API_VERSION}, name


def test_api_version_is_hardcoded_only_in_the_client():
    backend = REPO / "src" / "backend"
    paths = [
        path.relative_to(backend).as_posix()
        for path in backend.rglob("*.py")
        if "tests" not in path.parts and re.search(r"/slurm/v0\.0\.\d+", path.read_text())
    ]
    assert paths == []


def test_system_monitor_requests_the_backend_api_version(monkeypatch):
    class Settings:
        api_url, auth_token, user_name = "http://slurm", "token", "user"
        is_configured = True
        partition, cpus, memory = "cpu", 4, "8G"

    class Response:
        status_code = 200

        def __init__(self, url):
            self.url = url

        def json(self):
            return {
                "jobs": [{"job_state": ["RUNNING"]}],
                "nodes": [{"state": ["IDLE", "RESERVED"]}],
                "partitions": [
                    {
                        "name": "cpu",
                        "partition": {"state": ["UP"]},
                        "nodes": {"total": 4},
                        "cpus": {"total": 64},
                    }
                ],
            }

    urls = []

    def get(url, **_):
        urls.append(url)
        return Response(url)

    monkeypatch.setattr(system_monitor_service, "get_slurm_settings", Settings)
    monkeypatch.setattr("httpx.get", get)
    status = SystemMonitorService(db=None).get_slurm_status()

    assert urls == [
        f"http://slurm/slurm/{API_VERSION}/{endpoint}"
        for endpoint in ("diag", "jobs", "partitions", "nodes")
    ]
    assert status["active_jobs"] == 1
    assert status["node_status"] == {"IDLE": 1}
    assert status["partitions"][0]["total_cpus"] == 64
