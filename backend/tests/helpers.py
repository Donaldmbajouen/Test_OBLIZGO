"""Outils communs aux tests : petits jeux de données construits à la main."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pandas as pd

from app.loader import Dataset, prepare_dataset

DOUALA = ZoneInfo("Africa/Douala")


def make_raw(rows: list[dict]) -> pd.DataFrame:
    """DataFrame brut, comme lu dans le CSV (tout en texte). Chaque ligne peut omettre des champs."""
    defaults = {"service_id": "svc", "wallet": "mtn-momo", "status": "Success"}
    records = []
    for i, row in enumerate(rows):
        record = {"id": str(i + 1), "object_id": f"obj{i + 1}", **defaults, **row}
        record["amount"] = str(record["amount"])
        records.append(record)
    return pd.DataFrame(records)


def tx(username: str, amount: int, created_on: str, **extra) -> dict:
    """Une transaction : par défaut Success, avec un object_id unique."""
    return {"username": username, "amount": amount, "created_on": created_on, **extra}


def make_dataset(rows: list[dict], aliases: dict[str, str] | None = None) -> Dataset:
    return prepare_dataset(make_raw(rows), DOUALA, aliases)


def dt(text: str) -> datetime:
    """Date/heure locale à Douala, ex. dt("2026-12-11 00:00:00")."""
    return datetime.fromisoformat(text).replace(tzinfo=DOUALA)
