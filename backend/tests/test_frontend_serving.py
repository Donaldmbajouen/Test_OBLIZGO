"""Service du front par FastAPI : fichiers statiques, fallback SPA, priorité de l'API."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import router
from app.main import mount_frontend


@pytest.fixture
def client(tmp_path):
    static = tmp_path / "static"
    (static / "assets").mkdir(parents=True)
    (static / "index.html").write_text("<html>PAGE REACT</html>", encoding="utf-8")
    (static / "assets" / "app.js").write_text("console.log('ok')", encoding="utf-8")
    (static / "robots.txt").write_text("User-agent: *", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("SECRET", encoding="utf-8")  # hors du dossier servi

    app = FastAPI()
    app.include_router(router)  # l'API est déclarée avant le front, comme dans main.py
    mount_frontend(app, static)
    return TestClient(app)


def test_root_serves_index(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "PAGE REACT" in response.text


def test_assets_are_served(client):
    response = client.get("/assets/app.js")
    assert response.status_code == 200
    assert "console.log" in response.text


def test_missing_asset_returns_404_not_the_page(client):
    assert client.get("/assets/absent.js").status_code == 404


def test_existing_static_file_is_served(client):
    assert client.get("/robots.txt").text == "User-agent: *"


def test_unknown_route_falls_back_to_index_for_react_routing(client):
    response = client.get("/une/route/react")
    assert response.status_code == 200
    assert "PAGE REACT" in response.text


def test_unknown_api_route_returns_json_404(client):
    response = client.get("/api/inconnue")
    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_api_has_priority_over_the_front(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


@pytest.mark.parametrize("path", ["/../secret.txt", "/%2e%2e/secret.txt", "/assets/../../secret.txt"])
def test_path_traversal_cannot_read_files_outside_static_dir(client, path):
    response = client.get(path)
    assert "SECRET" not in response.text
