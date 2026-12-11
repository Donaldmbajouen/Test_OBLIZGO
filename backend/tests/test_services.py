from datetime import date, datetime, timezone

import pytest

from app.config import Settings
from app.loader import Dataset
from app.services import (
    PeriodError,
    get_now,
    pick_reference_date,
    previous_period,
    resolve_period,
    top_clients,
)
from tests.helpers import DOUALA, dt, make_dataset, tx

# « Maintenant » fixé au 11/12/2026 à 09:24 (Douala) : J = 2026-12-11.
NOW = dt("2026-12-11 09:24:00")


# --- Règle 4 : périodes --------------------------------------------------------------------

def test_today_goes_from_midnight_to_now_and_is_partial():
    start, end, label, partial = resolve_period("today", now=NOW)
    assert (start, end) == (dt("2026-12-11 00:00:00"), NOW)
    assert label == "Today" and partial is True


def test_yesterday_is_the_full_previous_day():
    start, end, label, partial = resolve_period("yesterday", now=NOW)
    assert (start, end) == (dt("2026-12-10 00:00:00"), dt("2026-12-11 00:00:00"))
    assert label == "Yesterday" and partial is False


def test_last_week_is_7_full_days_excluding_today():
    start, end, label, partial = resolve_period("last_week", now=NOW)
    assert (start, end) == (dt("2026-12-04 00:00:00"), dt("2026-12-11 00:00:00"))
    assert (end - start).days == 7
    assert partial is False


def test_last_28_days_excludes_today():
    start, end, _, partial = resolve_period("last_28_days", now=NOW)
    assert (start, end) == (dt("2026-11-13 00:00:00"), dt("2026-12-11 00:00:00"))
    assert (end - start).days == 28
    assert partial is False


def test_custom_includes_both_dates():
    start, end, label, partial = resolve_period("custom", date(2026, 12, 1), date(2026, 12, 3), now=NOW)
    assert (start, end) == (dt("2026-12-01 00:00:00"), dt("2026-12-04 00:00:00"))
    assert label == "Custom" and partial is False


def test_custom_single_day():
    start, end, *_ = resolve_period("custom", date(2026, 12, 1), date(2026, 12, 1), now=NOW)
    assert (end - start).days == 1


def test_custom_reversed_dates_raise():
    with pytest.raises(PeriodError):
        resolve_period("custom", date(2026, 12, 5), date(2026, 12, 1), now=NOW)


@pytest.mark.parametrize("start, end", [(None, date(2026, 12, 1)), (date(2026, 12, 1), None), (None, None)])
def test_custom_missing_date_raises(start, end):
    with pytest.raises(PeriodError):
        resolve_period("custom", start, end, now=NOW)


def test_unknown_period_raises():
    with pytest.raises(PeriodError):
        resolve_period("last_year", now=NOW)


def test_naive_now_is_refused():
    with pytest.raises(ValueError):
        resolve_period("today", now=datetime(2026, 12, 11, 9, 0))


# --- Fuseau --------------------------------------------------------------------------------

def test_utc_evening_is_already_next_day_in_douala():
    # 23:30 UTC le 10/12 = 00:30 le 11/12 à Douala (UTC+1) : « aujourd'hui » est le 11.
    now = get_now(Settings(), utc_now=datetime(2026, 12, 10, 23, 30, tzinfo=timezone.utc))
    assert now.tzinfo == DOUALA
    assert now.date() == date(2026, 12, 11)
    start, _, _, _ = resolve_period("today", now=now)
    assert start == dt("2026-12-11 00:00:00")


def test_reference_date_makes_today_a_full_day():
    # Date de référence fixée : « today » = [J 00:00, J+1 00:00), même si `now` est en milieu de journée.
    start, end, label, partial = resolve_period("today", now=NOW, reference_date=date(2026, 12, 11))
    assert (start, end) == (dt("2026-12-11 00:00:00"), dt("2026-12-12 00:00:00"))
    assert label == "Today" and partial is True  # J est le jour réel en cours


def test_past_reference_date_gives_complete_today():
    _, end, _, partial = resolve_period("today", now=NOW, reference_date=date(2026, 12, 5))
    assert end == dt("2026-12-06 00:00:00")
    assert partial is False


def test_reference_date_shifts_every_period():
    ref = date(2026, 12, 5)
    assert resolve_period("yesterday", now=NOW, reference_date=ref)[:2] == (dt("2026-12-04 00:00:00"), dt("2026-12-05 00:00:00"))
    assert resolve_period("last_week", now=NOW, reference_date=ref)[:2] == (dt("2026-11-28 00:00:00"), dt("2026-12-05 00:00:00"))


def test_transaction_at_23_59_59_5_is_counted_in_today_with_reference_date():
    dataset = make_dataset([
        tx("A", 10, "2026-12-11 23:59:59.500000"),  # dernière seconde du jour J
        tx("A", 100, "2026-12-12 00:00:00"),  # lendemain : exclu
    ])
    start, end, label, partial = resolve_period("today", now=NOW, reference_date=date(2026, 12, 11))
    result = top_clients(dataset, start, end, label=label, is_partial=partial)
    assert result.totals.total_amount == 10


def test_without_reference_date_today_stops_at_now():
    dataset = make_dataset([
        tx("A", 10, "2026-12-11 09:00:00"),
        tx("A", 100, "2026-12-11 23:59:59.500000"),  # après `now` (09:24) : pas encore arrivée
    ])
    start, end, *_ = resolve_period("today", now=NOW)
    assert end == NOW
    assert top_clients(dataset, start, end).totals.total_amount == 10


def test_pick_reference_date_priority():
    settings = Settings(reference_date=date(2026, 12, 11))
    assert pick_reference_date(date(2026, 12, 5), settings) == date(2026, 12, 5)  # paramètre > variable
    assert pick_reference_date(None, settings) == date(2026, 12, 11)  # variable
    assert pick_reference_date(None, Settings(reference_date=None)) is None  # date réelle


def test_transaction_boundaries_around_midnight():
    # 23:59:59 la veille -> dans « yesterday » ; 00:00:00 aujourd'hui -> hors de « yesterday ».
    dataset = make_dataset([
        tx("A", 10, "2026-12-09 23:59:59"),  # avant-hier : hors période
        tx("A", 20, "2026-12-10 00:00:00"),  # début de la veille : inclus
        tx("A", 30, "2026-12-10 23:59:59"),  # fin de la veille : inclus
        tx("A", 40, "2026-12-11 00:00:00"),  # aujourd'hui : exclu
    ])
    start, end, label, partial = resolve_period("yesterday", now=NOW)
    result = top_clients(dataset, start, end, label=label, is_partial=partial)
    assert result.totals.total_amount == 50
    assert result.totals.transactions == 2


def test_last_week_and_last_28_days_exclude_today():
    dataset = make_dataset([
        tx("A", 1, "2026-12-03 23:59:59"),  # J-8 : hors last_week
        tx("A", 10, "2026-12-04 00:00:00"),  # J-7 : premier instant de last_week
        tx("A", 100, "2026-12-10 23:59:59"),  # J-1 : dernier instant
        tx("A", 1000, "2026-12-11 00:00:00"),  # aujourd'hui : exclu
    ])
    week = top_clients(dataset, *resolve_period("last_week", now=NOW)[:2])
    assert week.totals.total_amount == 110
    month = top_clients(dataset, *resolve_period("last_28_days", now=NOW)[:2])
    assert month.totals.total_amount == 111


def test_custom_both_bounds_included():
    dataset = make_dataset([
        tx("A", 1, "2026-11-30 23:59:59"),
        tx("A", 10, "2026-12-01 00:00:00"),
        tx("A", 100, "2026-12-03 23:59:59"),
        tx("A", 1000, "2026-12-04 00:00:00"),
    ])
    start, end, *_ = resolve_period("custom", date(2026, 12, 1), date(2026, 12, 3), now=NOW)
    assert top_clients(dataset, start, end).totals.total_amount == 110


def test_today_window_ends_at_now():
    dataset = make_dataset([tx("A", 10, "2026-12-11 09:00:00"), tx("A", 20, "2026-12-11 10:00:00")])
    start, end, *_ = resolve_period("today", now=NOW)
    assert top_clients(dataset, start, end).totals.total_amount == 10


# --- Règles 6 et 7 : classement et indicateurs ---------------------------------------------

DAY = ("2026-12-10 00:00:00", "2026-12-11 00:00:00")


def window():
    return dt(DAY[0]), dt(DAY[1])


def test_ranking_sorts_by_amount_then_transactions_then_name():
    dataset = make_dataset([
        tx("ZETA", 100, "2026-12-10 10:00:00"),  # 100, 1 tx
        tx("ALPHA", 50, "2026-12-10 10:00:00"),  # 100, 2 tx
        tx("ALPHA", 50, "2026-12-10 11:00:00"),
        tx("BRAVO", 100, "2026-12-10 12:00:00"),  # 100, 1 tx, avant ZETA par le nom
        tx("TOP", 500, "2026-12-10 13:00:00"),
    ])
    result = top_clients(dataset, *window())
    assert [c.client for c in result.clients] == ["TOP", "ALPHA", "BRAVO", "ZETA"]
    assert [c.rank for c in result.clients] == [1, 2, 3, 4]


def test_limit_is_respected_and_bounded():
    rows = [tx(f"C{i:03d}", 1000 - i, "2026-12-10 10:00:00") for i in range(120)]
    dataset = make_dataset(rows)
    assert len(top_clients(dataset, *window(), limit=5).clients) == 5
    assert len(top_clients(dataset, *window()).clients) == 10  # défaut
    assert len(top_clients(dataset, *window(), limit=0).clients) == 1  # borné à 1
    assert len(top_clients(dataset, *window(), limit=1000).clients) == 100  # borné à 100


def test_clients_with_and_without_prefix_are_grouped_with_aliases():
    dataset = make_dataset([
        tx("68 - DINOSAT", 3000, "2026-12-10 08:00:00"),
        tx("DINOSAT", 2000, "2026-12-10 09:00:00"),
        tx("OTHER", 4000, "2026-12-10 10:00:00"),
    ])
    result = top_clients(dataset, *window())
    first = result.clients[0]
    assert first.client == "DINOSAT"
    assert first.amount == 5000
    assert first.transactions == 2
    assert first.aliases == ["68 - DINOSAT", "DINOSAT"]


def test_indicators_and_totals():
    dataset = make_dataset([
        tx("A", 100, "2026-12-10 08:00:00"),
        tx("A", 101, "2026-12-10 09:30:00"),  # dernière transaction de A
        tx("B", 300, "2026-12-10 07:00:00"),
        tx("C", 99, "2026-12-10 10:00:00"),
    ])
    result = top_clients(dataset, *window(), limit=2)
    assert result.totals.total_amount == 600
    assert result.totals.transactions == 4
    assert result.totals.active_clients == 3
    assert result.totals.top_share_pct == 83.5  # (300 + 201) / 600

    b, a = result.clients
    assert (b.client, b.amount, b.share_pct, b.transactions, b.average_amount) == ("B", 300, 50.0, 1, 300)
    assert (a.client, a.amount, a.share_pct, a.transactions) == ("A", 201, 33.5, 2)
    assert a.average_amount == 101  # 100,5 arrondi à l'unité
    assert a.last_transaction == dt("2026-12-10 09:30:00")


def test_non_success_transactions_are_ignored_in_ranking():
    dataset = make_dataset([
        tx("A", 100, "2026-12-10 08:00:00"),
        tx("A", 9999, "2026-12-10 08:00:00", status="FAILED"),
        tx("A", 9999, "2026-12-10 08:00:00", status="Simulated"),
    ])
    assert top_clients(dataset, *window()).totals.total_amount == 100


def test_empty_period_returns_zeros_without_error():
    dataset = make_dataset([tx("A", 100, "2026-12-01 08:00:00")])
    result = top_clients(dataset, *window())
    assert result.clients == []
    assert result.totals.model_dump() == {
        "total_amount": 0, "transactions": 0, "active_clients": 0, "top_share_pct": 0.0,
    }


def test_unloaded_dataset_does_not_crash():
    result = top_clients(Dataset(error="absent"), *window())
    assert result.clients == []
    assert result.period.coverage_warning is not None


def test_period_info_is_copied_in_result():
    dataset = make_dataset([tx("A", 1, "2026-12-10 08:00:00"), tx("A", 1, "2026-12-11 08:00:00")])
    start, end, label, partial = resolve_period("yesterday", now=NOW)
    period = top_clients(dataset, start, end, label=label, is_partial=partial).period
    assert (period.start, period.end, period.label, period.is_partial) == (start, end, "Yesterday", False)


# --- Règle 4 : avertissement de couverture ------------------------------------------------

def test_coverage_warning_when_period_exceeds_data():
    dataset = make_dataset([tx("A", 1, "2026-12-05 08:00:00"), tx("A", 1, "2026-12-10 08:00:00")])
    # Dans la couverture : pas d'avertissement (même si le premier instant est avant 08:00).
    inside = top_clients(dataset, dt("2026-12-05 00:00:00"), dt("2026-12-11 00:00:00"))
    assert inside.period.coverage_warning is None
    # Début avant les données.
    before = top_clients(dataset, dt("2026-12-04 00:00:00"), dt("2026-12-11 00:00:00"))
    assert before.period.coverage_warning is not None
    # Fin après les données.
    after = top_clients(dataset, dt("2026-12-05 00:00:00"), dt("2026-12-12 00:00:00"))
    assert after.period.coverage_warning is not None


# --- Règle 8 : taux de succès ----------------------------------------------------------------

def test_success_rate_counts_conclusive_attempts_only():
    dataset = make_dataset([
        tx("A", 100, "2026-12-10 08:00:00"),  # Success
        tx("A", 100, "2026-12-10 09:00:00"),  # Success
        tx("A", 100, "2026-12-10 10:00:00", status="FAILED"),  # échec
        tx("A", 100, "2026-12-10 11:00:00", status="Dropped"),  # échec
        tx("A", 100, "2026-12-10 12:00:00", status="Simulated"),  # non conclusif
        tx("A", 100, "2026-12-10 13:00:00", status="WaitingForPIN"),  # non conclusif
        tx("A", 100, "2026-12-10 14:00:00", status="CREATED"),  # non conclusif
        tx("A", 100, "2026-12-10 15:00:00", status=None),  # statut vide : ignoré
    ])
    row = top_clients(dataset, *window()).clients[0]
    assert (row.transactions, row.attempts) == (2, 4)
    assert row.success_rate_pct == 50.0


def test_success_rate_is_limited_to_the_period_and_the_client():
    dataset = make_dataset([
        tx("A", 100, "2026-12-10 08:00:00"),
        tx("A", 100, "2026-12-09 08:00:00", status="FAILED"),  # hors période : ignoré
        tx("B", 100, "2026-12-10 08:00:00"),
        tx("B", 100, "2026-12-10 09:00:00", status="FAILED"),
        tx("B", 100, "2026-12-10 10:00:00", status="FAILED"),
    ])
    rates = {c.client: c.success_rate_pct for c in top_clients(dataset, *window()).clients}
    assert rates == {"A": 100.0, "B": 33.33}


def test_success_rate_merges_aliases_of_the_same_client():
    dataset = make_dataset([
        tx("68 - DINOSAT", 100, "2026-12-10 08:00:00"),
        tx("DINOSAT", 100, "2026-12-10 09:00:00", status="FAILED"),
    ])
    row = top_clients(dataset, *window()).clients[0]
    assert (row.attempts, row.success_rate_pct) == (2, 50.0)


# --- Règle 8 : répartition Orange Money / MTN MoMo ---------------------------------------------

def test_wallet_split_sums_success_amounts_per_wallet():
    dataset = make_dataset([
        tx("A", 700, "2026-12-10 08:00:00", wallet="orange-money"),
        tx("A", 200, "2026-12-10 09:00:00", wallet="orange-money"),
        tx("A", 300, "2026-12-10 10:00:00", wallet="mtn-momo"),
        tx("A", 9999, "2026-12-10 11:00:00", wallet="mtn-momo", status="FAILED"),  # non encaissé : ignoré
        tx("B", 50, "2026-12-10 12:00:00", wallet="mtn-momo"),  # uniquement MTN
    ])
    rows = {c.client: c for c in top_clients(dataset, *window()).clients}
    assert (rows["A"].orange_money_amount, rows["A"].mtn_momo_amount) == (900, 300)
    assert rows["A"].orange_money_amount + rows["A"].mtn_momo_amount == rows["A"].amount
    assert (rows["B"].orange_money_amount, rows["B"].mtn_momo_amount) == (0, 50)


# --- Règle 8 : variation par rapport à la période précédente -----------------------------------

def test_previous_period_has_same_duration_and_precedes_the_period():
    for period in ["yesterday", "last_week", "last_28_days"]:
        start, end, *_ = resolve_period(period, now=NOW)
        prev_start, prev_end = previous_period(period, start, end)
        assert prev_end == start  # juste avant
        assert prev_end - prev_start == end - start  # même durée
    start, end, *_ = resolve_period("last_week", now=NOW)
    assert previous_period("last_week", start, end) == (dt("2026-11-27 00:00:00"), dt("2026-12-04 00:00:00"))


def test_previous_period_of_today_is_yesterday_over_the_same_elapsed_time():
    start, end, *_ = resolve_period("today", now=NOW)  # 00:00 -> 09:24
    assert previous_period("today", start, end) == (dt("2026-12-10 00:00:00"), dt("2026-12-10 09:24:00"))
    # Avec une date de référence : journée complète contre la veille complète.
    start, end, *_ = resolve_period("today", now=NOW, reference_date=date(2026, 12, 11))
    assert previous_period("today", start, end) == (dt("2026-12-10 00:00:00"), dt("2026-12-11 00:00:00"))


def test_previous_period_is_none_for_custom():
    start, end, *_ = resolve_period("custom", date(2026, 12, 1), date(2026, 12, 3), now=NOW)
    assert previous_period("custom", start, end) is None


def test_changes_are_computed_against_the_previous_period():
    dataset = make_dataset([
        tx("A", 150, "2026-12-10 08:00:00"),  # période : 150 (précédente : 100) -> +50 %
        tx("A", 100, "2026-12-09 08:00:00"),
        tx("B", 40, "2026-12-10 09:00:00"),  # période : 40 (précédente : 80) -> -50 %
        tx("B", 80, "2026-12-09 09:00:00"),
        tx("C", 10, "2026-12-10 10:00:00"),  # nouveau client : variation indéfinie
        tx("D", 70, "2026-12-09 10:00:00"),  # présent avant seulement
    ])
    start, end = window()
    result = top_clients(dataset, start, end, previous=previous_period("yesterday", start, end))
    changes = {c.client: c.amount_change_pct for c in result.clients}
    assert changes == {"A": 50.0, "B": -50.0, "C": None}
    comparison = result.comparison
    assert comparison.previous_total_amount == 250
    assert comparison.total_amount_change_pct == -20.0  # 200 contre 250
    assert (comparison.previous_start, comparison.previous_end) == (dt("2026-12-09 00:00:00"), dt("2026-12-10 00:00:00"))


def test_no_comparison_without_previous_argument():
    dataset = make_dataset([tx("A", 10, "2026-12-10 08:00:00")])
    result = top_clients(dataset, *window())
    assert result.comparison is None
    assert result.clients[0].amount_change_pct is None


def test_change_is_undefined_when_previous_total_is_zero():
    dataset = make_dataset([tx("A", 10, "2026-12-10 08:00:00")])
    start, end = window()
    result = top_clients(dataset, start, end, previous=previous_period("yesterday", start, end))
    assert result.comparison.previous_total_amount == 0
    assert result.comparison.total_amount_change_pct is None


def test_empty_period_with_previous_activity_is_minus_100_percent():
    dataset = make_dataset([tx("A", 80, "2026-12-09 08:00:00")])
    start, end = window()
    result = top_clients(dataset, start, end, previous=previous_period("yesterday", start, end))
    assert result.clients == []
    assert result.comparison.total_amount_change_pct == -100.0


def test_previous_period_is_none_for_unknown_period():
    assert previous_period("last_year", dt("2026-12-01 00:00:00"), dt("2026-12-02 00:00:00")) is None
