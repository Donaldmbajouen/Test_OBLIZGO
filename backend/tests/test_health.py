from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app

client = TestClient(app)  # sans `with` : le lifespan (chargement du CSV) n'est pas exécuté

EXPECTED_FIELDS = {
    "status",
    "version",
    "timezone",
    "reference_date",
    "data_path",
    "data_file_found",
    "data_loaded",
    "data_message",
    "dataset",
}


def test_health_returns_expected_fields():
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert set(body) == EXPECTED_FIELDS


def test_health_does_not_crash_when_csv_is_missing(monkeypatch):
    monkeypatch.setenv("DATA_PATH", "/chemin/inexistant.csv")
    get_settings.cache_clear()
    try:
        # Avec `with`, le lifespan s'exécute : le chargement doit échouer proprement.
        with TestClient(app) as started:
            body = started.get("/api/health").json()
        assert body["data_file_found"] is False
        assert body["data_loaded"] is False
        assert "introuvable" in body["data_message"]
        assert body["dataset"] is None
    finally:
        get_settings.cache_clear()


def test_health_reports_loaded_data(monkeypatch, tmp_path):
    csv = tmp_path / "t.csv"
    csv.write_text(
        "id;object_id;service_id;wallet;username;amount;status;created_on\n"
        "1;o1;s;mtn-momo;DINOSAT;3000;Success;2026-12-01 10:00:00\n"
        "2;o2;s;mtn-momo;DINOSAT;100;FAILED;2026-12-02 10:00:00\n",
        encoding="utf-8-sig",
    )
    monkeypatch.setenv("DATA_PATH", str(csv))
    monkeypatch.setenv("ALIASES_PATH", str(tmp_path / "none.json"))
    get_settings.cache_clear()
    try:
        with TestClient(app) as started:
            body = started.get("/api/health").json()
        assert body["data_loaded"] is True
        assert body["data_message"] is None
        assert body["dataset"]["raw_rows"] == 2
        assert body["dataset"]["success_count"] == 1
    finally:
        get_settings.cache_clear()


def test_reference_date_overrides_today(monkeypatch):
    monkeypatch.setenv("REFERENCE_DATE", "2026-12-11")
    monkeypatch.setenv("APP_TIMEZONE", "Africa/Douala")
    get_settings.cache_clear()
    try:
        body = client.get("/api/health").json()
        assert body["reference_date"] == "2026-12-11"
        assert body["timezone"] == "Africa/Douala"
    finally:
        get_settings.cache_clear()


def test_unknown_api_route_returns_json_404():
    response = client.get("/api/nope")
    assert response.status_code == 404
