from datetime import date, datetime, timezone

import pytest
from pydantic import ValidationError

from app.config import Settings


def test_defaults(monkeypatch):
    # Isolé de l'environnement : dans Docker, DATA_PATH et ALIASES_PATH sont définis par l'image.
    for name in ("DATA_PATH", "ALIASES_PATH", "APP_TIMEZONE", "REFERENCE_DATE", "TOP_LIMIT_DEFAULT"):
        monkeypatch.delenv(name, raising=False)
    settings = Settings(_env_file=None)
    assert settings.data_path == "data/transactions.csv"
    assert settings.aliases_path == "data/aliases.json"
    assert settings.app_timezone == "Africa/Douala"
    assert settings.reference_date is None
    assert settings.top_limit_default == 10


def test_values_come_from_environment(monkeypatch):
    monkeypatch.setenv("DATA_PATH", "/tmp/x.csv")
    monkeypatch.setenv("TOP_LIMIT_DEFAULT", "25")
    monkeypatch.setenv("REFERENCE_DATE", "2026-12-11")
    settings = Settings(_env_file=None)
    assert settings.data_path == "/tmp/x.csv"
    assert settings.top_limit_default == 25
    assert settings.reference_date == date(2026, 12, 11)


def test_empty_reference_date_means_not_set(monkeypatch):
    # docker-compose définit REFERENCE_DATE= (vide) quand l'utilisateur n'en fournit pas.
    monkeypatch.setenv("REFERENCE_DATE", "")
    assert Settings(_env_file=None).reference_date is None


def test_invalid_reference_date_is_rejected(monkeypatch):
    monkeypatch.setenv("REFERENCE_DATE", "11/12/2026")
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_unknown_timezone_is_rejected_with_a_clear_message():
    with pytest.raises(ValidationError, match="Fuseau horaire inconnu"):
        Settings(app_timezone="Mars/Olympus", _env_file=None)


def test_tz_property_is_a_zoneinfo():
    assert Settings(app_timezone="Africa/Douala", _env_file=None).tz.key == "Africa/Douala"


def test_effective_today_uses_reference_date_when_set():
    assert Settings(reference_date=date(2026, 12, 11), _env_file=None).effective_today() == date(2026, 12, 11)


def test_effective_today_without_reference_is_a_real_date_in_the_app_timezone(monkeypatch):
    monkeypatch.delenv("REFERENCE_DATE", raising=False)
    today = Settings(_env_file=None).effective_today()
    assert isinstance(today, date)
    # Écart d'au plus un jour avec la date UTC (Douala = UTC+1).
    assert abs((today - datetime.now(timezone.utc).date()).days) <= 1
