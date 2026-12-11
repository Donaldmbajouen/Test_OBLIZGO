"""Contrôles de prérequis de run.sh (il s'arrête avant de créer le venv ou d'installer quoi que ce soit).

run.ps1 ne peut pas être testé ici (pas de PowerShell) : il est relu à la main.
"""

import shutil
import subprocess
import sys
from pathlib import Path

import pytest

RUN_SH = Path(__file__).resolve().parents[2] / "run.sh"
BASH = "/bin/bash"

# run.sh n'est pas copié dans l'image Docker ; sous Windows il n'y a pas de bash.
pytestmark = pytest.mark.skipif(
    not RUN_SH.exists() or not Path(BASH).exists(), reason="run.sh ou bash indisponible"
)


def make_bin(tmp_path: Path, *, python: bool, node_version: str | None) -> Path:
    """Dossier de faux exécutables, utilisé comme seul PATH du script."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    # Outils système dont run.sh a besoin pour trouver son dossier (les seuls autorisés en plus des faux).
    for tool in ("readlink", "dirname"):
        (bin_dir / tool).symlink_to(shutil.which(tool))
    if python:
        # python3 = wrapper vers l'interpréteur des tests (>= 3.11, avec venv).
        wrapper = bin_dir / "python3"
        wrapper.write_text(f'#!/bin/sh\nexec "{sys.executable}" "$@"\n')
        wrapper.chmod(0o755)
    if node_version:
        node = bin_dir / "node"
        # run.sh appelle `node -p ...` (version majeure) et `node --version`.
        node.write_text(f'#!/bin/sh\nif [ "$1" = "-p" ]; then echo {node_version.split(".")[0]}; else echo v{node_version}; fi\n')
        node.chmod(0o755)
        npm = bin_dir / "npm"
        npm.write_text("#!/bin/sh\nexit 0\n")
        npm.chmod(0o755)
    return bin_dir


def run_script(bin_dir: Path):
    env = {"PATH": str(bin_dir), "HOME": str(bin_dir)}
    return subprocess.run([BASH, str(RUN_SH)], env=env, capture_output=True, text=True, timeout=60)


def test_fails_clearly_when_python_is_missing(tmp_path):
    result = run_script(make_bin(tmp_path, python=False, node_version="20.11.0"))
    assert result.returncode == 1
    assert "Python 3.11+ introuvable" in result.stderr


def test_fails_clearly_when_node_is_missing(tmp_path):
    result = run_script(make_bin(tmp_path, python=True, node_version=None))
    assert result.returncode == 1
    assert "Node.js 20+ introuvable" in result.stderr


def test_fails_clearly_when_node_is_too_old(tmp_path):
    result = run_script(make_bin(tmp_path, python=True, node_version="18.19.0"))
    assert result.returncode == 1
    assert "Node 20+ requis" in result.stderr
    assert "v18.19.0" in result.stderr
