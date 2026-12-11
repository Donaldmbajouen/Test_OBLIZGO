# ---- Étape 1 : construction du front avec Node ----
FROM node:20-slim AS frontend-build
WORKDIR /frontend
# On copie d'abord les fichiers de dépendances pour profiter du cache Docker
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- Étape 2 : backend Python qui sert aussi le front ----
FROM python:3.11-slim
WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    STATIC_DIR=/app/static \
    DATA_PATH=/app/data/transactions.csv \
    ALIASES_PATH=/app/data/aliases.json

COPY backend/requirements.txt ./
RUN pip install -r requirements.txt

COPY backend/ ./
COPY --from=frontend-build /frontend/dist ./static

# Dossier du CSV (monté en volume par docker-compose)
RUN mkdir -p /app/data

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
