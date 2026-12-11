"""Chargement du CSV de transactions en mémoire (une seule fois, au démarrage).

Règles : docs/business-rules.md, règles 1 (source, dédoublonnage), 2 (statut Success),
3 (created_on en heure Africa/Douala) et 5 (identité client).
"""

import json
import logging
import re
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd

from .config import Settings

logger = logging.getLogger(__name__)

# Seules colonnes utiles : les autres ne sont même pas lues (économie de mémoire).
USED_COLUMNS = ["id", "object_id", "service_id", "wallet", "username", "amount", "status", "created_on"]

# Statuts non conclusifs : ni un succès ni un échec, donc exclus des « tentatives » du taux de succès.
# (Le statut vide est exclu lui aussi, voir prepare_dataset.)
NON_CONCLUSIVE_STATUSES = {"Simulated", "CREATED", "WaitingForPIN", "INITIATED"}

# Préfixe numérique d'un nom : "68 - DINOSAT" -> "DINOSAT" (règle 5).
_PREFIX_RE = re.compile(r"^\s*\d+\s*-\s*")


def normalize_client_name(raw: str) -> str:
    """Nom normalisé d'un client (règle 5).

    Retire le préfixe `^\\s*\\d+\\s*-\\s*`, supprime les espaces en trop et met en majuscules.
    Un nom purement numérique n'a pas de tiret : il reste tel quel ("37" reste "37",
    distinct de "37 - MEGAHERTZ" qui donne "MEGAHERTZ").
    """
    text = "" if raw is None else str(raw)
    without_prefix = _PREFIX_RE.sub("", text, count=1)
    # split() sans argument coupe sur tous les espaces : join recolle avec un seul espace.
    return " ".join(without_prefix.split()).upper()


def load_aliases(path: str) -> dict[str, str]:
    """Lit la table d'alias manuelle. Fichier absent = dictionnaire vide (aucun effet).

    Les clés et valeurs sont normalisées, pour que l'alias s'applique quelle que soit la casse saisie.
    """
    file = Path(path)
    if not file.is_file():
        return {}
    try:
        data = json.loads(file.read_text(encoding="utf-8-sig"))
        if not isinstance(data, dict):
            raise ValueError("le JSON doit être un objet {\"NOM\": \"NOM CIBLE\"}")
        return {normalize_client_name(k): normalize_client_name(v) for k, v in data.items()}
    except (ValueError, OSError) as exc:  # json.JSONDecodeError est un ValueError
        raise ValueError(f"Fichier d'alias invalide ({path}) : {exc}") from exc


@dataclass
class Dataset:
    """Données chargées une fois pour toutes, plus quelques métadonnées."""

    transactions: pd.DataFrame = field(default_factory=pd.DataFrame)  # uniquement les Success
    attempts: pd.DataFrame = field(default_factory=pd.DataFrame)  # tentatives conclusives (Success inclus) : created_on, client
    raw_rows: int = 0  # lignes lues dans le CSV
    duplicates_removed: int = 0  # lignes retirées par le dédoublonnage sur object_id
    success_count: int = 0  # transactions Success conservées
    client_count: int = 0  # clients distincts (après normalisation et alias) parmi les Success
    coverage_start: datetime | None = None  # plus ancien created_on du fichier (tous statuts)
    coverage_end: datetime | None = None  # plus récent created_on du fichier (tous statuts)
    load_seconds: float | None = None
    loaded: bool = False
    error: str | None = None  # message si le chargement a échoué


def prepare_dataset(raw: pd.DataFrame, tz: ZoneInfo, aliases: dict[str, str] | None = None) -> Dataset:
    """Transforme le contenu brut du CSV en Dataset. Fonction sans accès fichier (donc testable)."""
    df = raw[USED_COLUMNS].copy()
    raw_rows = len(df)

    # created_on : précision variable (avec ou sans microsecondes) -> format="mixed".
    # Les dates du CSV sont naïves : on les interprète en heure Africa/Douala (règle 3).
    df["created_on"] = pd.to_datetime(df["created_on"], format="mixed").dt.tz_localize(tz)
    df["amount"] = pd.to_numeric(df["amount"]).astype("int64")

    # Règle 1 : une demande de paiement (object_id) est comptée une seule fois, avec sa
    # ligne Success si elle existe. On trie les Success en premier (tri stable), puis on
    # garde la première ligne de chaque object_id.
    df["_is_success"] = df["status"] == "Success"
    df = df.sort_values("_is_success", ascending=False, kind="stable")
    df = df.drop_duplicates(subset="object_id", keep="first")
    duplicates_removed = raw_rows - len(df)

    # La couverture se mesure sur tout le fichier dédoublonné, quel que soit le statut.
    coverage_start = df["created_on"].min().to_pydatetime() if len(df) else None
    coverage_end = df["created_on"].max().to_pydatetime() if len(df) else None

    # Règle 5 : nom normalisé, calculé une fois par username distinct (rapide), puis alias.
    aliases = aliases or {}
    client_by_username = {
        name: aliases.get(normalize_client_name(name), normalize_client_name(name))
        for name in df["username"].dropna().unique()
    }
    df["client"] = df["username"].map(client_by_username)

    # Règle 8 (taux de succès) : tentatives = tous les statuts conclusifs. Sont exclus les statuts
    # non conclusifs et le statut vide.
    conclusive = df["status"].notna() & ~df["status"].isin(NON_CONCLUSIVE_STATUSES)
    attempts = df.loc[conclusive, ["created_on", "client"]].reset_index(drop=True)

    # Règle 2 : seules les transactions Success sont encaissées.
    df = df[df["_is_success"]].drop(columns="_is_success")

    return Dataset(
        transactions=df.reset_index(drop=True),
        attempts=attempts,
        raw_rows=raw_rows,
        duplicates_removed=duplicates_removed,
        success_count=len(df),
        client_count=int(df["client"].nunique()),
        coverage_start=coverage_start,
        coverage_end=coverage_end,
        loaded=True,
    )


def load_dataset(settings: Settings) -> Dataset:
    """Charge le CSV indiqué par DATA_PATH. Ne lève jamais : une erreur est renvoyée dans Dataset.error."""
    path = Path(settings.data_path)
    if not path.is_file():
        return Dataset(error=f"Fichier de transactions introuvable : {path}")

    started = time.perf_counter()
    try:
        # sep=";" et utf-8-sig (retire le BOM). dtype=str : on laisse prepare_dataset convertir.
        raw = pd.read_csv(
            path,
            sep=";",
            encoding="utf-8-sig",
            low_memory=False,
            usecols=USED_COLUMNS,
            dtype=str,
        )
        dataset = prepare_dataset(raw, settings.tz, load_aliases(settings.aliases_path))
    except Exception as exc:  # noqa: BLE001 - on veut tout signaler dans /api/health
        logger.exception("Chargement des données impossible")
        return Dataset(error=f"Fichier illisible ({path}) : {exc}")

    dataset.load_seconds = round(time.perf_counter() - started, 2)
    logger.info(
        "Données chargées en %.2f s : %d lignes, %d doublons retirés, %d Success",
        dataset.load_seconds,
        dataset.raw_rows,
        dataset.duplicates_removed,
        dataset.success_count,
    )
    return dataset
