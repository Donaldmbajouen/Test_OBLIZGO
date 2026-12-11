"""Configuration de l'application, lue depuis les variables d'environnement."""

from datetime import date, datetime
from functools import lru_cache
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Un éventuel fichier .env est lu, mais les variables d'environnement l'emportent.
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Chemin du CSV de transactions.
    data_path: str = "data/transactions.csv"
    # Table d'alias optionnelle (JSON {"NOM NORMALISÉ": "NOM CIBLE"}). Fichier absent = aucun effet.
    aliases_path: str = "data/aliases.json"
    # Fuseau de référence. Le serveur tourne en UTC : on ne se fie jamais à l'heure système.
    app_timezone: str = "Africa/Douala"
    # Remplace « aujourd'hui » si elle est définie (format YYYY-MM-DD).
    reference_date: date | None = None
    # Nombre de clients renvoyés par défaut dans le classement.
    top_limit_default: int = 10

    @field_validator("reference_date", mode="before")
    @classmethod
    def empty_reference_date_is_none(cls, value):
        # `REFERENCE_DATE=` (vide) dans un fichier .env ou docker-compose = non définie.
        return None if value == "" else value

    @field_validator("app_timezone")
    @classmethod
    def timezone_must_exist(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            # Erreur de configuration lisible au démarrage, plutôt qu'une KeyError obscure.
            raise ValueError(f"Fuseau horaire inconnu : {value!r} (exemple : Africa/Douala)") from exc
        return value

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.app_timezone)

    def effective_today(self) -> date:
        """Date de référence : REFERENCE_DATE si définie, sinon aujourd'hui dans APP_TIMEZONE."""
        if self.reference_date is not None:
            return self.reference_date
        return datetime.now(self.tz).date()


@lru_cache
def get_settings() -> Settings:
    return Settings()
