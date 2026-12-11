"""Point d'entrée : crée l'application FastAPI, monte l'API et sert le front React."""

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import __version__
from .api import router
from .config import get_settings
from .loader import load_dataset

# Dossier du front construit par Vite (frontend/dist, ou /app/static dans Docker).
STATIC_DIR = Path(
    os.getenv("STATIC_DIR", Path(__file__).resolve().parents[2] / "frontend" / "dist")
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Au démarrage : charge le CSV une seule fois en mémoire (jamais d'exception, voir load_dataset)."""
    app.state.dataset = load_dataset(get_settings())
    yield


app = FastAPI(title="Top clients API", version=__version__, lifespan=lifespan)
app.include_router(router)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Erreurs de paramètres au même format que les autres erreurs : {"detail": "..."}."""
    messages = []
    for error in exc.errors():
        field = ".".join(str(part) for part in error["loc"] if part != "query")
        messages.append(f"{field} : {error['msg']}")
    return JSONResponse(status_code=422, content={"detail": " ; ".join(messages)})


def mount_frontend(app: FastAPI, static_dir: Path) -> None:
    """Sert le front construit (fichiers statiques) et renvoie index.html pour les routes React.

    À appeler APRÈS les routes /api, /docs et /openapi.json : elles ont ainsi la priorité.
    """
    # Fichiers générés par Vite (JS, CSS) : /assets/...
    app.mount("/assets", StaticFiles(directory=static_dir / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str):
        """Sert un fichier statique s'il existe, sinon index.html (routage côté React)."""
        if full_path.startswith("api/"):
            # Une URL /api inconnue doit renvoyer 404 JSON, pas la page React.
            raise HTTPException(status_code=404, detail="Not Found")
        candidate = (static_dir / full_path).resolve()
        # is_relative_to : empêche de sortir du dossier avec des "../".
        if candidate.is_file() and candidate.is_relative_to(static_dir.resolve()):
            return FileResponse(candidate)
        return FileResponse(static_dir / "index.html")


if STATIC_DIR.is_dir():
    mount_frontend(app, STATIC_DIR)
