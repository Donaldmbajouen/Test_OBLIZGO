"""Tests de l'API avec un petit dataset injecté (le gros CSV n'est jamais lu)."""

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.loader import Dataset
from app.main import app
from tests.helpers import make_dataset, tx

TOP = "/api/top-clients"


@pytest.fixture
def client(monkeypatch):
    """Client avec REFERENCE_DATE=2026-12-11 et quelques transactions réparties sur plusieurs jours."""
    monkeypatch.setenv("REFERENCE_DATE", "2026-12-11")
    get_settings.cache_clear()
    app.state.dataset = make_dataset([
        tx("68 - DINOSAT", 3000, "2026-12-11 08:00:00"),  # J (today)
        tx("DINOSAT", 2000, "2026-12-10 10:00:00"),  # J-1
        tx("MBAPPE CABLE", 9000, "2026-12-05 10:00:00"),  # dans last_week et last_28_days
        tx("ORBIT NETWORK", 500, "2026-11-20 10:00:00"),  # dans last_28_days seulement
        tx("ORBIT NETWORK", 700, "2026-11-10 10:00:00"),  # avant le 13/11 : hors last_28_days
        tx("ZED", 100, "2026-12-10 11:00:00", status="FAILED"),  # ignoré
    ])
    yield TestClient(app)  # sans `with` : le lifespan (chargement du CSV) n'est pas exécuté
    get_settings.cache_clear()
    del app.state.dataset


def top(client, **params):
    return client.get(TOP, params=params)


# --- 200 -----------------------------------------------------------------------------------

@pytest.mark.parametrize(
    "period, total, clients",
    [
        ("today", 3000, ["DINOSAT"]),
        ("yesterday", 2000, ["DINOSAT"]),
        ("last_week", 11000, ["MBAPPE CABLE", "DINOSAT"]),
        ("last_28_days", 11500, ["MBAPPE CABLE", "DINOSAT", "ORBIT NETWORK"]),
    ],
)
def test_each_period_returns_200(client, period, total, clients):
    response = top(client, period=period)
    assert response.status_code == 200
    body = response.json()
    assert body["totals"]["total_amount"] == total
    assert [c["client"] for c in body["clients"]] == clients
    assert body["period"]["label"]
    assert "generated_at" in body


def test_today_is_flagged_as_partial(client):
    assert top(client, period="today").json()["period"]["is_partial"] is True
    assert top(client, period="yesterday").json()["period"]["is_partial"] is False


def test_response_has_expected_shape(client):
    body = top(client, period="last_28_days", limit=1).json()
    assert set(body) == {"period", "totals", "clients", "comparison", "generated_at"}
    assert set(body["totals"]) == {"total_amount", "transactions", "active_clients", "top_share_pct"}
    assert len(body["clients"]) == 1
    assert set(body["clients"][0]) == {
        "rank", "client", "aliases", "amount", "share_pct", "transactions", "attempts", "success_rate_pct",
        "average_amount", "amount_change_pct", "orange_money_amount", "mtn_momo_amount", "last_transaction",
    }


def test_custom_valid_period(client):
    response = top(client, period="custom", start="2026-12-10", end="2026-12-11")
    assert response.status_code == 200
    body = response.json()
    assert body["totals"]["total_amount"] == 5000  # 3000 (J) + 2000 (J-1), deux bornes incluses
    assert body["clients"][0]["aliases"] == ["68 - DINOSAT", "DINOSAT"]


def test_start_and_end_are_ignored_when_period_is_not_custom(client):
    response = top(client, period="yesterday", start="2026-01-01", end="2026-01-02")
    assert response.json()["totals"]["total_amount"] == 2000


# --- 422 : format homogène {"detail": "..."} ------------------------------------------------

@pytest.mark.parametrize(
    "params",
    [
        {"period": "custom"},  # dates manquantes
        {"period": "custom", "start": "2026-12-01"},  # fin manquante
        {"period": "custom", "start": "2026-12-05", "end": "2026-12-01"},  # début > fin
        {"period": "last_year"},  # période inconnue
        {},  # période manquante
        {"period": "today", "limit": 0},
        {"period": "today", "limit": 101},
        {"period": "custom", "start": "01/12/2026", "end": "2026-12-05"},  # date mal formée
        {"period": "today", "reference_date": "pas-une-date"},
    ],
)
def test_invalid_requests_return_422_with_detail_string(client, params):
    response = top(client, **params)
    assert response.status_code == 422
    assert isinstance(response.json()["detail"], str)
    assert response.json()["detail"]


def test_422_messages_are_helpful(client):
    assert "obligatoires" in top(client, period="custom").json()["detail"]
    assert "limit" in top(client, period="today", limit=0).json()["detail"]


def test_limit_bounds_are_accepted(client):
    assert top(client, period="today", limit=1).status_code == 200
    assert top(client, period="today", limit=100).status_code == 200


# --- 503 -----------------------------------------------------------------------------------

def test_503_when_data_is_not_loaded(client, monkeypatch):
    monkeypatch.setenv("DATA_PATH", "data/transactions.csv")
    get_settings.cache_clear()
    app.state.dataset = Dataset(error="Fichier de transactions introuvable : data/transactions.csv")
    response = top(client, period="yesterday")
    assert response.status_code == 503
    # Texte exact : phrases correctement ponctuées, emplacement du CSV indiqué.
    assert response.json()["detail"] == (
        "Données non chargées : Fichier de transactions introuvable : data/transactions.csv. "
        "Déposez le fichier CSV de transactions dans data/transactions.csv "
        "(variable DATA_PATH ; avec Docker : dossier ./data du projet), "
        "puis redémarrez l'application."
    )
    assert client.get("/api/meta").status_code == 503


def test_503_message_does_not_double_the_final_period(client):
    app.state.dataset = Dataset(error="Données non chargées.")  # erreur déjà terminée par un point
    detail = top(client, period="today").json()["detail"]
    assert ".." not in detail and ". ." not in detail


def test_422_takes_precedence_over_503(client):
    app.state.dataset = Dataset(error="absent")
    assert top(client, period="custom").status_code == 422


# --- reference_date ------------------------------------------------------------------------

def test_reference_date_parameter_overrides_environment_variable(client):
    # La variable d'environnement vaut 2026-12-11 (voir fixture) ; le paramètre la remplace.
    body = top(client, period="yesterday", reference_date="2026-12-06").json()
    assert body["period"]["start"].startswith("2026-12-05T00:00:00")
    assert body["totals"]["total_amount"] == 9000  # MBAPPE CABLE le 05/12


def test_environment_variable_is_used_without_parameter(client):
    body = top(client, period="yesterday").json()
    assert body["period"]["start"].startswith("2026-12-10T00:00:00")


def test_today_with_reference_date_covers_the_full_day(client):
    app.state.dataset = make_dataset([tx("A", 10, "2026-12-11 23:59:59.500000")])
    body = top(client, period="today").json()
    assert body["totals"]["total_amount"] == 10
    assert body["period"]["end"].startswith("2026-12-12T00:00:00")


# --- /api/meta -----------------------------------------------------------------------------

def test_meta_returns_200_with_expected_content(client):
    response = client.get("/api/meta")
    assert response.status_code == 200
    body = response.json()
    assert body["success_transactions"] == 5
    assert body["clients"] == 3  # DINOSAT (2 appellations), MBAPPE CABLE, ORBIT NETWORK
    assert body["timezone"] == "Africa/Douala"
    assert body["reference_date"] == "2026-12-11"
    assert body["reference_date_active"] is True  # vient de REFERENCE_DATE
    assert body["coverage_start"].startswith("2026-11-10T10:00:00")
    assert body["coverage_end"].startswith("2026-12-11T08:00:00")
    assert [p["value"] for p in body["periods"]] == ["today", "yesterday", "last_week", "last_28_days", "custom"]


def test_meta_reference_date_active_flag(client, monkeypatch):
    # Paramètre de requête : forcé, et il prime sur la variable d'environnement.
    body = client.get("/api/meta", params={"reference_date": "2026-12-05"}).json()
    assert (body["reference_date"], body["reference_date_active"]) == ("2026-12-05", True)

    # Ni paramètre ni REFERENCE_DATE : date réelle, donc pas « active ».
    monkeypatch.delenv("REFERENCE_DATE")
    get_settings.cache_clear()
    body = client.get("/api/meta").json()
    assert body["reference_date_active"] is False
    assert body["reference_date"] == get_settings().effective_today().isoformat()


# --- Comparaison avec la période précédente ----------------------------------------------------

def test_comparison_is_present_for_predefined_periods_only(client):
    body = top(client, period="last_week").json()
    assert body["comparison"] is not None
    assert body["comparison"]["previous_start"].startswith("2026-11-27T00:00:00")  # 7 jours avant le 04/12
    assert body["comparison"]["previous_end"].startswith("2026-12-04T00:00:00")

    custom = top(client, period="custom", start="2026-12-10", end="2026-12-11").json()
    assert custom["comparison"] is None
    assert custom["clients"][0]["amount_change_pct"] is None


def test_default_limit_comes_from_top_limit_default(client, monkeypatch):
    app.state.dataset = make_dataset([tx(f"C{i}", 100 + i, "2026-12-10 08:00:00") for i in range(8)])
    monkeypatch.setenv("TOP_LIMIT_DEFAULT", "3")
    get_settings.cache_clear()
    assert len(top(client, period="yesterday").json()["clients"]) == 3
    assert len(top(client, period="yesterday", limit=5).json()["clients"]) == 5  # le paramètre l'emporte


def test_generated_at_is_in_the_application_timezone(client):
    assert top(client, period="yesterday").json()["generated_at"].endswith("+01:00")  # Africa/Douala
