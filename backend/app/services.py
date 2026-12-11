"""Logique métier : périodes et top clients.

Toutes les règles viennent de docs/business-rules.md (numéro de règle indiqué en commentaire).
Les fonctions sont pures : l'heure courante est toujours injectée, jamais lue ici
(sauf dans get_now, dont c'est le seul rôle).
"""

from datetime import date, datetime, time, timedelta, timezone

from .config import Settings
from .loader import Dataset
from .schemas import ClientRow, Comparison, MetaResponse, PeriodInfo, PeriodOption, Totals, TopClientsResult

# Périodes proposées, dans l'ordre d'affichage du sélecteur (règle 4).
PERIOD_LABELS = {
    "today": "Today",
    "yesterday": "Yesterday",
    "last_week": "Last week",
    "last_28_days": "Last 28 days",
    "custom": "Custom",
}

# Valeurs de la colonne `wallet` du CSV.
WALLET_ORANGE, WALLET_MTN = "orange-money", "mtn-momo"

# Bornes du paramètre limit (règle 6 : 10 par défaut).
LIMIT_MIN, LIMIT_MAX = 1, 100


class PeriodError(ValueError):
    """Période invalide (le futur endpoint la transformera en erreur 422)."""


def get_now(settings: Settings, utc_now: datetime | None = None) -> datetime:
    """Heure courante de l'application, toujours en Africa/Douala (jamais l'heure naïve du serveur).

    `utc_now` ne sert qu'à injecter une heure dans les tests.
    """
    utc_now = utc_now or datetime.now(timezone.utc)
    return utc_now.astimezone(settings.tz)


def pick_reference_date(requested: date | None, settings: Settings) -> date | None:
    """Date de référence effective : paramètre de la requête > variable REFERENCE_DATE > aucune (date réelle)."""
    return requested or settings.reference_date


def resolve_period(
    period: str,
    start: date | None = None,
    end: date | None = None,
    *,
    now: datetime,
    reference_date: date | None = None,
) -> tuple[datetime, datetime, str, bool]:
    """Convertit une période nommée en intervalle semi-ouvert [début, fin) (règle 4).

    - `now` : heure courante, exprimée dans le fuseau de l'application (voir get_now).
    - `reference_date` : si elle est fixée, elle remplace « aujourd'hui » (J) et « today » couvre
      la journée complète [J 00:00, J+1 00:00). Sinon J est la date de `now` et « today » s'arrête à `now`.
    Renvoie (début, fin, libellé, is_partial).
    """
    if now.tzinfo is None:
        raise ValueError("now doit être une date avec fuseau horaire")

    tz = now.tzinfo
    real_today = now.date()
    today = reference_date or real_today  # J

    def midnight(day: date) -> datetime:
        return datetime.combine(day, time.min, tzinfo=tz)

    if period not in PERIOD_LABELS:
        raise PeriodError(f"Période inconnue : {period!r}")
    label = PERIOD_LABELS[period]

    if period == "today":
        # Sans date de référence : de J 00:00 jusqu'à maintenant. Avec une date de référence : toute la journée J.
        end_dt = now if reference_date is None else midnight(today + timedelta(days=1))
        # La journée est partielle tant que J est le jour réel en cours ; une date de référence passée est complète.
        return midnight(today), end_dt, label, today >= real_today
    if period == "yesterday":
        return midnight(today - timedelta(days=1)), midnight(today), label, False
    if period == "last_week":
        # 7 jours glissants complets J-7 -> J-1 : aujourd'hui est exclu.
        return midnight(today - timedelta(days=7)), midnight(today), label, False
    if period == "last_28_days":
        return midnight(today - timedelta(days=28)), midnight(today), label, False

    # custom
    if start is None or end is None:
        raise PeriodError("Les dates de début et de fin sont obligatoires pour une période personnalisée.")
    if start > end:
        raise PeriodError("La date de début doit être antérieure ou égale à la date de fin.")
    # Les deux dates sont incluses : la fin exclusive est le lendemain de `end` à 00:00.
    return midnight(start), midnight(end + timedelta(days=1)), label, False


def previous_period(period: str, start_dt: datetime, end_dt: datetime) -> tuple[datetime, datetime] | None:
    """Période précédente de même durée, pour comparer (règle 8). None pour une période personnalisée.

    - yesterday, last_week, last_28_days : la fenêtre de même durée qui précède juste le début.
    - today : la veille sur la même durée écoulée (si J 00:00 -> 09:24, la veille 00:00 -> 09:24), pour
      comparer des heures comparables plutôt qu'une journée partielle à une journée complète.
    """
    if period not in PERIOD_LABELS or period == "custom":
        return None
    duration = end_dt - start_dt
    previous_start = start_dt - (timedelta(days=1) if period == "today" else duration)
    return previous_start, previous_start + duration


def _coverage_warning(dataset: Dataset, start_dt: datetime, end_dt: datetime) -> str | None:
    """Avertit si la période sort, même partiellement, des jours couverts par les données (règle 4)."""
    if dataset.coverage_start is None or dataset.coverage_end is None:
        return "Aucune donnée n'est chargée."
    first_day, last_day = dataset.coverage_start.date(), dataset.coverage_end.date()
    # Dernier jour réellement inclus dans [start, end) : on recule d'une microseconde.
    period_first, period_last = start_dt.date(), (end_dt - timedelta(microseconds=1)).date()
    if period_first < first_day or period_last > last_day:
        return (
            f"La période demandée ({period_first} au {period_last}) dépasse la couverture "
            f"des données ({first_day} au {last_day}) : les résultats peuvent être incomplets."
        )
    return None


def _pct(part: int, whole: int) -> float:
    """Pourcentage arrondi à 2 décimales ; 0 si le total est nul (pas de division par zéro)."""
    return round(part * 100 / whole, 2) if whole else 0.0


def _change_pct(current: int, previous: int) -> float | None:
    """Variation en % entre deux montants ; None si le montant précédent est nul (variation indéfinie)."""
    return round((current - previous) * 100 / previous, 2) if previous else None


def _rate(successes: int, attempts: int) -> float | None:
    """Taux de succès en %, ou None s'il n'y a eu aucune tentative."""
    return round(successes * 100 / attempts, 2) if attempts else None


def top_clients(
    dataset: Dataset,
    start_dt: datetime,
    end_dt: datetime,
    limit: int = 10,
    *,
    label: str = "Custom",
    is_partial: bool = False,
    previous: tuple[datetime, datetime] | None = None,
) -> TopClientsResult:
    """Classement des clients sur [start_dt, end_dt) (règles 6 et 7).

    `label` et `is_partial` viennent de resolve_period : ils sont simplement recopiés dans la réponse.
    `previous` (voir previous_period) active la comparaison avec la période précédente.
    """
    limit = max(LIMIT_MIN, min(LIMIT_MAX, limit))
    period = PeriodInfo(
        start=start_dt,
        end=end_dt,
        label=label,
        is_partial=is_partial,
        coverage_warning=_coverage_warning(dataset, start_dt, end_dt),
    )

    df = dataset.transactions
    # Règle 3 : rattachement par created_on, intervalle semi-ouvert [début, fin).
    in_period = df[(df["created_on"] >= start_dt) & (df["created_on"] < end_dt)] if len(df) else df

    # Période précédente : montants par client, pour les variations.
    previous_by_client = None
    if previous is not None and len(df):
        previous_df = df[(df["created_on"] >= previous[0]) & (df["created_on"] < previous[1])]
        previous_by_client = previous_df.groupby("client")["amount"].sum()

    def comparison_for(total: int) -> Comparison | None:
        if previous is None or previous_by_client is None:
            return None
        previous_total = int(previous_by_client.sum())
        return Comparison(
            previous_start=previous[0],
            previous_end=previous[1],
            previous_total_amount=previous_total,
            total_amount_change_pct=_change_pct(total, previous_total),
        )

    if in_period.empty:
        return TopClientsResult(
            period=period,
            totals=Totals(total_amount=0, transactions=0, active_clients=0, top_share_pct=0.0),
            clients=[],
            comparison=comparison_for(0),
        )

    grouped = in_period.groupby("client").agg(
        amount=("amount", "sum"),
        transactions=("amount", "size"),
        last_transaction=("created_on", "max"),
        aliases=("username", lambda names: sorted(set(names))),
    )
    # Règle 6 : montant décroissant, puis nombre de transactions décroissant, puis nom croissant.
    # Règle 8 : tentatives conclusives de la période, par client (pour le taux de succès).
    attempts = dataset.attempts
    in_window = (attempts["created_on"] >= start_dt) & (attempts["created_on"] < end_dt)
    attempts_by_client = attempts[in_window].groupby("client").size()

    ranked = grouped.reset_index().sort_values(
        ["amount", "transactions", "client"], ascending=[False, False, True]
    )

    total_amount = int(ranked["amount"].sum())
    top = ranked.head(limit)

    # Règle 8 : montants Success par client et par wallet, pour les clients affichés seulement.
    by_wallet = in_period[in_period["client"].isin(top["client"])].groupby(["client", "wallet"])["amount"].sum()

    clients = []
    for rank, row in enumerate(top.itertuples(index=False), start=1):
        attempts_count = int(attempts_by_client.get(row.client, 0))
        clients.append(
            ClientRow(
                rank=rank,
                client=row.client,
                aliases=row.aliases,
                amount=int(row.amount),
                share_pct=_pct(int(row.amount), total_amount),
                transactions=int(row.transactions),
                attempts=attempts_count,
                success_rate_pct=_rate(int(row.transactions), attempts_count),
                # Moyenne arrondie à l'unité (0,5 arrondi vers le haut).
                average_amount=int(row.amount / row.transactions + 0.5),
                amount_change_pct=(
                    _change_pct(int(row.amount), int(previous_by_client.get(row.client, 0)))
                    if previous_by_client is not None
                    else None
                ),
                orange_money_amount=int(by_wallet.get((row.client, WALLET_ORANGE), 0)),
                mtn_momo_amount=int(by_wallet.get((row.client, WALLET_MTN), 0)),
                last_transaction=row.last_transaction.to_pydatetime(),
            )
        )
    totals = Totals(
        total_amount=total_amount,
        transactions=int(ranked["transactions"].sum()),
        active_clients=len(ranked),
        top_share_pct=_pct(int(top["amount"].sum()), total_amount),
    )
    return TopClientsResult(period=period, totals=totals, clients=clients, comparison=comparison_for(total_amount))


def build_meta(dataset: Dataset, settings: Settings, reference_date: date | None = None) -> MetaResponse:
    """Informations pour le front : couverture des données, périodes disponibles, fuseau, date de référence.

    `reference_date` est la date forcée (voir pick_reference_date) ou None si l'on utilise la date réelle.
    """
    return MetaResponse(
        coverage_start=dataset.coverage_start,
        coverage_end=dataset.coverage_end,
        success_transactions=dataset.success_count,
        clients=dataset.client_count,
        periods=[PeriodOption(value=value, label=label) for value, label in PERIOD_LABELS.items()],
        timezone=settings.app_timezone,
        reference_date=reference_date or settings.effective_today(),
        reference_date_active=reference_date is not None,
    )
