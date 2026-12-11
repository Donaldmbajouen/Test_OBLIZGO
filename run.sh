#!/usr/bin/env bash
# Plan B sans Docker (Debian / Ubuntu / Mint).
# Vérifie Python 3.11+ et Node 20+, crée un venv, installe les dépendances,
# construit le front, puis lance l'application sur http://localhost:8000.
set -euo pipefail

# Toujours travailler depuis la racine du projet, quel que soit le dossier d'appel
cd "$(dirname "$(readlink -f "$0")")"

PORT="${PORT:-8000}"
# 0.0.0.0 = joignable depuis le réseau local (test sur mobile) ; HOST=127.0.0.1 = accès local uniquement
HOST="${HOST:-0.0.0.0}"

fail() {
  echo "ERREUR : $1" >&2
  exit 1
}

# --- 1. Prérequis ---
# On cherche un Python >= 3.11 qui dispose aussi du module venv.
PYTHON=""
FOUND_WITHOUT_VENV=""
for candidate in python3.13 python3.12 python3.11 python3; do
  command -v "$candidate" >/dev/null 2>&1 || continue
  "$candidate" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' || continue
  if "$candidate" -c 'import venv, ensurepip' 2>/dev/null; then
    PYTHON="$candidate"
    break
  fi
  FOUND_WITHOUT_VENV="$candidate"
done
if [ -z "$PYTHON" ]; then
  if [ -n "$FOUND_WITHOUT_VENV" ]; then
    fail "Le module venv manque pour $FOUND_WITHOUT_VENV. Installer : sudo apt install ${FOUND_WITHOUT_VENV}-venv"
  fi
  fail "Python 3.11+ introuvable (voir INSTALL.md, section 2 : sur Ubuntu 22.04 / Mint 21, python3.11 vient du PPA deadsnakes)."
fi

command -v node >/dev/null 2>&1 || fail "Node.js 20+ introuvable (voir INSTALL.md, section 2)."
command -v npm >/dev/null 2>&1 || fail "npm introuvable (voir INSTALL.md, section 2)."
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || fail "Node 20+ requis, version détectée : $(node --version)."

echo "Python : $("$PYTHON" --version) | Node : $(node --version)"

# --- 2. Backend : venv + dépendances ---
if [ ! -d .venv ]; then
  echo "Création de l'environnement virtuel .venv ..."
  "$PYTHON" -m venv .venv
fi
.venv/bin/pip install --quiet --disable-pip-version-check -r backend/requirements.txt

# --- 3. Frontend : dépendances + build ---
echo "Construction du front ..."
(cd frontend && npm ci --no-audit --no-fund && npm run build)

# --- 4. Lancement ---
[ -f data/transactions.csv ] || echo "Attention : data/transactions.csv est absent (l'API démarre quand même)."
echo "Application disponible sur http://localhost:${PORT}"
exec .venv/bin/uvicorn app.main:app --app-dir backend --host "$HOST" --port "$PORT"
