import pytest
from fastapi.testclient import TestClient
from backend.main import app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("BAI_DB_PATH", str(tmp_path / "isolated.sqlite3"))
    with TestClient(app) as test_client:
        yield test_client
