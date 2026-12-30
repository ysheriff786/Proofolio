"""Test bootstrap: isolate database/storage and keep external AI disabled."""
import os
import tempfile
from pathlib import Path

import pytest

_TMP = Path(tempfile.mkdtemp(prefix="proofolio_tests_"))
os.environ.update(
    {
        "DATABASE_URL": f"sqlite:///{(_TMP / 'test.db').as_posix()}",
        "LOCAL_STORAGE_DIR": str(_TMP / "storage"),
        "JWT_SECRET": "test-only-secret-not-used-outside-pytest-0123456789",
        "SEED_DEMO_DATA": "true",
        "DEMO_MODE": "true",
        "GEMINI_API_KEY": "",
        "AUTO_CREATE_TABLES": "true",
        "STORAGE_BACKEND": "local",
        "SUPABASE_URL": "",
        "SUPABASE_SERVICE_KEY": "",
        "COOKIE_SECURE": "false",
        "MAX_UPLOAD_MB": "10",
    }
)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def fresh_client():
    with TestClient(app) as test_client:
        yield test_client
