"""Validation sur les vraies données (hors tests unitaires).

Usage (depuis la racine du projet) :
    .venv/bin/python backend/scripts/sanity_check.py

Charge le vrai CSV avec REFERENCE_DATE=2026-12-11 (sauf si la variable est déjà définie) et
affiche, pour chaque période, le nombre de transactions, le total et le numéro 1.
"""

import os
import sys
from pathlib import Path

import pandas as pd

# Permet d'importer le package `app` quel que soit le dossier d'appel.
BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

if not os.environ.get("REFERENCE_DATE"):  # absente ou vide (docker-compose la définit à vide)
    os.environ["REFERENCE_DATE"] = "2026-12-11"
os.environ.setdefault("DATA_PATH", str(ROOT_DIR / "data" / "transactions.csv"))
os.environ.setdefault("ALIASES_PATH", str(ROOT_DIR / "data" / "aliases.json"))

from app.config import get_settings  # noqa: E402  (après la définition des variables d'environnement)
from app.loader import load_dataset, normalize_client_name  # noqa: E402
from app.services import get_now, pick_reference_date, resolve_period, top_clients  # noqa: E402


def fmt(number: int) -> str:
    return f"{number:,}".replace(",", " ")


def main() -> None:
    settings = get_settings()
    dataset = load_dataset(settings)
    if not dataset.loaded:
        sys.exit(f"Chargement impossible : {dataset.error}")

    print(f"REFERENCE_DATE = {settings.reference_date} | fuseau = {settings.app_timezone}")
    print(
        f"Chargement : {dataset.load_seconds} s | {fmt(dataset.raw_rows)} lignes | "
        f"{dataset.duplicates_removed} doublons object_id retirés | {fmt(dataset.success_count)} Success"
    )
    print(f"Couverture : {dataset.coverage_start} -> {dataset.coverage_end}\n")

    now = get_now(settings)
    reference = pick_reference_date(None, settings)
    print(f"{'Période':<14}{'Tx':>8}{'Total':>14}   N°1 (montant)")
    for period in ["today", "yesterday", "last_week", "last_28_days"]:
        start, end, label, partial = resolve_period(period, now=now, reference_date=reference)
        result = top_clients(dataset, start, end, 10, label=label, is_partial=partial)
        first = result.clients[0] if result.clients else None
        top1 = f"{first.client} ({fmt(first.amount)})" if first else "-"
        print(f"{period:<14}{fmt(result.totals.transactions):>8}{fmt(result.totals.total_amount):>14}   {top1}")
        if result.period.coverage_warning:
            print(f"   ! {result.period.coverage_warning}")

    # Contrôle DINOSAT : "68 - DINOSAT" et "DINOSAT" doivent former un seul client sur 28 jours.
    start, end, label, partial = resolve_period("last_28_days", now=now, reference_date=reference)
    result = top_clients(dataset, start, end, 100, label=label, is_partial=partial)
    dinosat = next((c for c in result.clients if c.client == "DINOSAT"), None)
    print("\nDINOSAT sur 28 jours :", end=" ")
    if dinosat:
        print(f"{fmt(dinosat.amount)} en {dinosat.transactions} tx, rang {dinosat.rank}, appellations {dinosat.aliases}")
    else:
        print("absent du top 100")

    # Nombre de noms distincts avant / après normalisation, tous statuts confondus.
    usernames = pd.read_csv(
        settings.data_path, sep=";", encoding="utf-8-sig", usecols=["username"], dtype=str
    )["username"].dropna().unique()
    normalized = {normalize_client_name(name) for name in usernames}
    print(f"\nUsernames distincts (tous statuts) : {len(usernames)} bruts -> {len(normalized)} normalisés")


if __name__ == "__main__":
    main()
