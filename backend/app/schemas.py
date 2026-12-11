"""Modèles Pydantic des réponses de l'API."""

from datetime import date, datetime
from enum import Enum

from pydantic import BaseModel


class DatasetInfo(BaseModel):
    """Métadonnées du chargement du CSV."""

    raw_rows: int
    duplicates_removed: int
    success_count: int
    coverage_start: datetime | None
    coverage_end: datetime | None
    load_seconds: float | None


class HealthResponse(BaseModel):
    status: str
    version: str
    timezone: str
    reference_date: date
    data_path: str
    data_file_found: bool
    data_loaded: bool
    data_message: str | None  # raison de l'échec si data_loaded est false
    dataset: DatasetInfo | None


class PeriodInfo(BaseModel):
    start: datetime  # inclus
    end: datetime  # exclu
    label: str
    is_partial: bool  # vrai pour "today" : la journée n'est pas terminée
    coverage_warning: str | None


class Totals(BaseModel):
    total_amount: int
    transactions: int
    active_clients: int
    top_share_pct: float  # part du top N dans le montant total, en %


class ClientRow(BaseModel):
    rank: int
    client: str
    aliases: list[str]  # appellations brutes regroupées (username du CSV)
    amount: int
    share_pct: float  # part du montant total de la période, en %
    transactions: int
    attempts: int  # tentatives conclusives (Success, FAILED, Dropped...) de la période
    success_rate_pct: float | None  # transactions / tentatives, en % ; None si aucune tentative
    average_amount: int
    orange_money_amount: int  # part du montant encaissé via Orange Money
    mtn_momo_amount: int  # part du montant encaissé via MTN MoMo
    amount_change_pct: float | None = None  # variation du montant vs période précédente, en % ; None si pas de comparaison ou client absent avant
    last_transaction: datetime


class Comparison(BaseModel):
    """Comparaison avec la période précédente de même durée (périodes prédéfinies uniquement)."""

    previous_start: datetime  # inclus
    previous_end: datetime  # exclu
    previous_total_amount: int
    total_amount_change_pct: float | None  # None si le montant précédent est nul


class TopClientsResult(BaseModel):
    period: PeriodInfo
    totals: Totals
    clients: list[ClientRow]
    comparison: Comparison | None = None


class PeriodName(str, Enum):
    """Périodes acceptées par le paramètre `period` (visibles dans Swagger)."""

    today = "today"
    yesterday = "yesterday"
    last_week = "last_week"
    last_28_days = "last_28_days"
    custom = "custom"


class TopClientsResponse(TopClientsResult):
    generated_at: datetime  # heure de génération, en Africa/Douala


class PeriodOption(BaseModel):
    value: str
    label: str


class MetaResponse(BaseModel):
    coverage_start: datetime | None  # plus ancien created_on du fichier
    coverage_end: datetime | None  # plus récent created_on du fichier
    success_transactions: int
    clients: int
    periods: list[PeriodOption]
    timezone: str
    reference_date: date  # date prise comme « aujourd'hui » (paramètre, REFERENCE_DATE ou date réelle)
    reference_date_active: bool  # vrai si cette date est forcée (paramètre ou REFERENCE_DATE), faux si c'est la date réelle


class ErrorResponse(BaseModel):
    detail: str
