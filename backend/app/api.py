"""Routes de l'API, toutes préfixées par /api.

Ce module ne contient aucune règle métier : il lit les paramètres, appelle services.py
et traduit les erreurs en codes HTTP.
"""

from datetime import date
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request

from . import services
from .config import get_settings
from .loader import Dataset
from .schemas import (
    DatasetInfo,
    ErrorResponse,
    HealthResponse,
    MetaResponse,
    PeriodName,
    TopClientsResponse,
)

router = APIRouter(prefix="/api")

ERROR_RESPONSES = {
    422: {"model": ErrorResponse, "description": "Paramètres invalides"},
    503: {"model": ErrorResponse, "description": "Données non chargées (CSV absent ou illisible)"},
}


def _dataset(request: Request) -> Dataset:
    """Jeu de données chargé au démarrage (voir main.py) ; Dataset vide si le lifespan n'a pas tourné."""
    return getattr(request.app.state, "dataset", None) or Dataset(error="Données non chargées.")


def _require_loaded(request: Request) -> Dataset:
    """Renvoie les données, ou répond 503 avec un message qui indique où déposer le CSV."""
    dataset = _dataset(request)
    if not dataset.loaded:
        settings = get_settings()
        reason = (dataset.error or "").rstrip(". ")
        raise HTTPException(
            status_code=503,
            detail=(
                f"Données non chargées : {reason}. "
                f"Déposez le fichier CSV de transactions dans {settings.data_path} "
                "(variable DATA_PATH ; avec Docker : dossier ./data du projet), "
                "puis redémarrez l'application."
            ),
        )
    return dataset


@router.get("/health", response_model=HealthResponse, tags=["system"])
def health(request: Request) -> HealthResponse:
    """État du service. Ne plante jamais, même si le CSV est absent."""
    settings = get_settings()
    dataset = _dataset(request)
    return HealthResponse(
        status="ok",
        version=request.app.version,
        timezone=settings.app_timezone,
        reference_date=settings.effective_today(),
        data_path=settings.data_path,
        data_file_found=Path(settings.data_path).is_file(),
        data_loaded=dataset.loaded,
        data_message=dataset.error,
        dataset=DatasetInfo(
            raw_rows=dataset.raw_rows,
            duplicates_removed=dataset.duplicates_removed,
            success_count=dataset.success_count,
            coverage_start=dataset.coverage_start,
            coverage_end=dataset.coverage_end,
            load_seconds=dataset.load_seconds,
        )
        if dataset.loaded
        else None,
    )


@router.get(
    "/top-clients",
    response_model=TopClientsResponse,
    responses=ERROR_RESPONSES,
    tags=["top clients"],
    summary="Top clients sur une période",
)
def get_top_clients(
    request: Request,
    period: Annotated[
        PeriodName,
        Query(description="Période à analyser.", examples=["last_28_days"]),
    ],
    start: Annotated[
        date | None,
        Query(description="Premier jour inclus (YYYY-MM-DD). Obligatoire si `period=custom`, ignoré sinon.",
              examples=["2026-11-01"]),
    ] = None,
    end: Annotated[
        date | None,
        Query(description="Dernier jour inclus (YYYY-MM-DD). Obligatoire si `period=custom`, ignoré sinon.",
              examples=["2026-11-30"]),
    ] = None,
    limit: Annotated[
        int | None,
        Query(ge=1, le=100,
              description="Nombre de clients renvoyés, entre 1 et 100. Défaut : 10 (variable TOP_LIMIT_DEFAULT).",
              examples=[10]),
    ] = None,
    reference_date: Annotated[
        date | None,
        Query(description="Remplace « aujourd'hui » pour cette requête (YYYY-MM-DD). "
                          "Priorité : ce paramètre, puis la variable REFERENCE_DATE, puis la date réelle.",
              examples=["2026-12-11"]),
    ] = None,
) -> TopClientsResponse:
    """Classement des clients par montant encaissé sur la période choisie.

    **Règles clés** (détail dans `docs/business-rules.md`) :

    - Seules les transactions au statut `Success` sont comptées, une fois par demande de paiement (`object_id`).
    - Une transaction appartient à une période d'après sa date `created_on`, en heure **Africa/Douala**,
      sur un intervalle semi-ouvert [début, fin).
    - `today` : de 00:00 jusqu'à maintenant (journée partielle). Si une date de référence est fixée,
      c'est la journée complète.
    - `yesterday` : la veille complète. `last_week` (7 jours) et `last_28_days` se terminent hier :
      **aujourd'hui est exclu**.
    - `custom` : `start` et `end` inclus, en journées entières.
    - Les clients `NOM` et `XXX - NOM` (préfixe numérique) sont regroupés en un seul client.
    - Tri : montant décroissant, puis nombre de transactions décroissant, puis nom croissant.
    - Pour les périodes prédéfinies, `comparison` et `amount_change_pct` donnent la variation par rapport à la
      période précédente de même durée (`today` est comparé à la veille sur la même durée écoulée).
    """
    settings = get_settings()
    now = services.get_now(settings)
    reference = services.pick_reference_date(reference_date, settings)
    try:
        start_dt, end_dt, label, is_partial = services.resolve_period(
            period.value, start, end, now=now, reference_date=reference
        )
    except services.PeriodError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    dataset = _require_loaded(request)
    result = services.top_clients(
        dataset,
        start_dt,
        end_dt,
        limit if limit is not None else settings.top_limit_default,
        label=label,
        is_partial=is_partial,
        previous=services.previous_period(period.value, start_dt, end_dt),
    )
    return TopClientsResponse(**result.model_dump(), generated_at=now)


@router.get(
    "/meta",
    response_model=MetaResponse,
    responses={503: ERROR_RESPONSES[503]},
    tags=["top clients"],
    summary="Métadonnées pour l'interface",
)
def get_meta(
    request: Request,
    reference_date: Annotated[
        date | None,
        Query(description="Même rôle que pour /api/top-clients : date forcée pour cette requête (YYYY-MM-DD).",
              examples=["2026-12-11"]),
    ] = None,
) -> MetaResponse:
    """Couverture des données, nombre de transactions Success et de clients, périodes disponibles,
    fuseau et date de référence effective (`reference_date_active` indique si elle est forcée).
    Sert à borner le sélecteur de dates."""
    settings = get_settings()
    reference = services.pick_reference_date(reference_date, settings)
    return services.build_meta(_require_loaded(request), settings, reference)
