# Top clients

Application web qui classe les clients par **montant encaissé** (transactions `Success`) sur la période de son choix : *Today*, *Yesterday*, *Last week*, *Last 28 days* ou deux dates au calendrier. Les clients `NOM` et `XXX - NOM` sont regroupés en un seul.

| Desktop (1280 px) | Mobile (390 px) |
|---|---|
| ![Desktop](docs/screenshots/desktop-1280.png) | ![Mobile](docs/screenshots/mobile-390.png) |

**Sommaire** : [Fonctionnalités](#fonctionnalités) · [Démarrage rapide](#démarrage-rapide) · [Utilisation](#utilisation) · [Configuration](#configuration) · [Règles métier](#règles-métier-et-hypothèses) · [Tests](#tests) · [Architecture](#architecture) · [Limites connues](#limites-connues-et-pistes-damélioration)

## Fonctionnalités

- **Top clients** par période, avec rang, montant, part du total, nombre de transactions, montant moyen, dernière transaction et appellations regroupées.
- **Indicateurs bonus** : taux de succès, répartition Orange Money / MTN MoMo, variation par rapport à la période précédente.
- **Interface mobile first** : tableau sur grand écran (les barres de part sont dessinées dans les lignes), cartes sur téléphone et tablette ; thème clair ou sombre ; la vue choisie est conservée dans l'URL.
- **API REST** documentée (Swagger), erreurs au format homogène `{"detail": "..."}`.
- **Déploiement autonome** : un seul conteneur, un seul port (8000), sans base de données ni nginx.

## Démarrage rapide

Prérequis : Docker avec Compose v2.

```bash
cp /chemin/vers/transactions.csv data/transactions.csv    # le nom doit être exactement transactions.csv
REFERENCE_DATE=2026-12-11 docker compose up --build
```

Ouvrir ensuite **http://localhost:8000**. Arrêt : `Ctrl+C`, puis `docker compose down`.

> **Pourquoi `REFERENCE_DATE` ?** Les données s'arrêtent le 11/12/2026. Sans cette variable, « aujourd'hui » est la date réelle de la machine : lancée plus tard, l'application aurait des périodes *Today* et *Yesterday* vides. La variable est facultative.

**Installation pas à pas** (Docker, ou sans Docker avec `run.sh` / `run.ps1`), vérification et dépannage : **[INSTALL.md](INSTALL.md)**, pour Linux (Debian, Ubuntu, Mint) et Windows.

## Utilisation

| Adresse | Contenu |
|---|---|
| http://localhost:8000 | Interface |
| http://localhost:8000/docs | Swagger (schéma OpenAPI : `/openapi.json`) |
| http://localhost:8000/api/health | État du service et du chargement des données |

La vue est décrite par l'URL, par exemple `/?period=last_28_days&limit=10` ou `/?period=custom&start=2026-11-01&end=2026-11-30`. Le paramètre `reference_date=2026-12-11` remplace « aujourd'hui » pour cette vue.

### API

| Endpoint | Rôle |
|---|---|
| `GET /api/top-clients` | Top clients sur une période |
| `GET /api/meta` | Couverture des données, périodes disponibles, fuseau, date de référence |
| `GET /api/health` | État du service |

Paramètres de `/api/top-clients` :

| Paramètre | Valeurs |
|---|---|
| `period` | `today`, `yesterday`, `last_week`, `last_28_days`, `custom` |
| `start`, `end` | `YYYY-MM-DD`, obligatoires pour `custom` (dates incluses) |
| `limit` | 1 à 100 (défaut 10) |
| `reference_date` | `YYYY-MM-DD`. Priorité : paramètre, puis `REFERENCE_DATE`, puis date réelle |

```bash
curl "http://localhost:8000/api/top-clients?period=last_28_days&reference_date=2026-12-11&limit=5"
curl "http://localhost:8000/api/top-clients?period=custom&start=2026-11-01&end=2026-11-30&limit=5"
```

Erreurs : **422** (paramètre invalide, `custom` sans dates, début après fin, `limit` hors bornes) et **503** (CSV non chargé : le message indique où le déposer).

### Collection Postman

Importer [postman/top-clients.postman_collection.json](postman/top-clients.postman_collection.json) (application démarrée). Variables : `baseUrl` (`http://localhost:8000`) et `refDate` (`2026-12-11`, passée en `reference_date` pour des résultats stables). Chaque requête contient ses tests (code HTTP, champs clés).

## Configuration

Variables d'environnement, toutes optionnelles (modèle dans [.env.example](.env.example)).

| Variable | Défaut | Rôle |
|---|---|---|
| `DATA_PATH` | `data/transactions.csv` | Chemin du CSV de transactions |
| `ALIASES_PATH` | `data/aliases.json` | Table d'alias optionnelle (voir ci-dessous) |
| `APP_TIMEZONE` | `Africa/Douala` | Fuseau de tous les calculs de dates (l'heure système n'est jamais utilisée) |
| `REFERENCE_DATE` | vide (date réelle) | Date `YYYY-MM-DD` qui remplace « aujourd'hui » |
| `TOP_LIMIT_DEFAULT` | `10` | Taille par défaut du classement |
| `HOST` | `0.0.0.0` | Adresse d'écoute de `run.sh` / `run.ps1` (`127.0.0.1` : accès local uniquement) |
| `PORT` | `8000` | Port d'écoute de `run.sh` / `run.ps1` |

Dans Docker, `DATA_PATH` et `ALIASES_PATH` pointent vers `/app/data/` (dossier `data/` monté en lecture seule).

**Table d'alias.** Pour corriger à la main des variantes que le regroupement automatique ne couvre pas (fautes de frappe), créer `data/aliases.json` :

```json
{ "YABSERCIVES": "YAB SERVICES" }
```

L'alias s'applique après la normalisation des noms. Fichier absent : aucun effet. Fichier invalide : erreur signalée par `/api/health`. Redémarrer l'application après modification.

## Règles métier et hypothèses

Référence complète et numérotée : [docs/business-rules.md](docs/business-rules.md).

| Sujet | Décision |
|---|---|
| Source | Uniquement `transactions.csv`. Une demande de paiement (`object_id`) est comptée une seule fois, avec sa ligne `Success` s'il y en a une |
| Transaction encaissée | Statut `Success` uniquement |
| Date retenue | `created_on`, en heure **Africa/Douala**, intervalles `[début, fin)`. `processed_on` est écartée (vide pour 31 % des `Success`) |
| *Today* | J 00:00 → maintenant (journée partielle, signalée). Avec une date de référence : journée complète |
| *Yesterday* | J-1 complet |
| *Last week* | **7 jours glissants**, J-7 → J-1. L'énoncé exclut aujourd'hui sans parler de semaine calendaire : on l'aligne sur *Last 28 days*, ce qui donne toujours 7 jours complets |
| *Last 28 days* | J-28 → J-1 |
| *Custom* | Deux dates incluses. Début après fin : erreur 422. Avertissement si la plage sort des données |
| Regroupement des noms | Préfixe `^\d+\s*-\s*` retiré, majuscules, espaces réduits : `68 - DINOSAT` = `DINOSAT` |
| Noms numériques | **Non fusionnés** avec un code de préfixe (`37` ≠ `37 - MEGAHERTZ`) : rien ne prouve qu'ils désignent le même client |
| Rapprochement approximatif | Aucun automatique ; la table d'alias manuelle sert aux corrections validées |
| Classement | Montant décroissant, puis nombre de transactions décroissant, puis nom croissant |
| Taux de succès | `Success` / tentatives conclusives (`Success`, `FAILED`, `Dropped`, `APIError`, `CANCELLED`, `RequestException`). Sont ignorés `Simulated`, `CREATED`, `WaitingForPIN`, `INITIATED` et le statut vide |
| Variation | % par rapport à la période précédente de même durée (périodes prédéfinies seulement). *Today* est comparé à la veille sur la même durée écoulée |
| Chiffre d'affaires | **Non calculable** : `fees` vaut 0 partout. Les montants sont des volumes encaissés, pas des revenus |
| `gateway_payer.csv` | **Non utilisé** : cumul sur toute la vie de chaque client, sans transaction datée, donc inutilisable pour classer sur une période |

## Tests

```bash
.venv/bin/pytest backend                              # backend, en local (Windows : .venv\Scripts\pytest backend)
docker compose run --rm --no-deps app pytest          # backend, dans le conteneur (Python 3.11)
cd frontend && npm test && npm run build              # frontend : tests Vitest, puis vérification TypeScript
npx newman run postman/top-clients.postman_collection.json   # collection Postman (application démarrée)
```

| Suite | Contenu | Volume |
|---|---|---|
| Backend (pytest) | Périodes et fuseau, normalisation des noms, dédoublonnage, statuts, classement, indicateurs bonus, chargement du CSV, configuration, API (200, 422, 503), service du front, prérequis de `run.sh` | 145 tests |
| Frontend (Vitest) | Formatage fr-FR, URL de la vue, client API, annulation des requêtes, thème, panneaux d'analyse, composants, écran complet avec faux serveur | 157 tests |
| Postman (newman) | Tous les endpoints, périodes et cas d'erreur | 11 requêtes, 35 assertions |

Les tests n'utilisent pas le gros CSV : ils construisent de petits jeux de données. Dans le conteneur, les 3 tests de `run.sh` sont ignorés (le script n'y est pas). `run.ps1` n'est pas testable automatiquement sous Linux : il est relu à la main.

Pour valider sur les vraies données : `.venv/bin/python backend/scripts/sanity_check.py` (transactions, total et n°1 de chaque période, avec `REFERENCE_DATE=2026-12-11`).

**Avertissement attendu.** pytest affiche `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead.` C'est un simple avis de dépréciation de Starlette : les tests passent et `httpx` reste la dépendance retenue (version épinglée).

## Architecture

| Couche | Technologie |
|---|---|
| Backend | Python 3.11, FastAPI, pandas, pydantic-settings |
| Frontend | React 18, Vite, TypeScript, police IBM Plex Sans auto-hébergée (aucun appel externe) |
| Tests | pytest, Vitest + Testing Library, newman |
| Livraison | Dockerfile multi-étapes (Node 20 compile le front, Python 3.11 sert l'API et le front), Docker Compose |

Le CSV est lu une seule fois au démarrage (3 à 4 s) et gardé en mémoire. Les versions des dépendances sont épinglées.

```
.
├── backend/
│   ├── app/
│   │   ├── main.py          # application FastAPI, chargement du CSV, service du front (fallback SPA)
│   │   ├── api.py           # routes /api, sans logique métier
│   │   ├── services.py      # périodes et calcul du top clients (fonctions pures)
│   │   ├── loader.py        # lecture du CSV, dédoublonnage, normalisation des noms, alias
│   │   ├── schemas.py       # modèles Pydantic
│   │   └── config.py        # configuration par variables d'environnement
│   ├── tests/               # tests pytest
│   ├── scripts/             # sanity_check.py : validation sur le vrai CSV
│   └── requirements.txt
├── frontend/src/            # App, composants, client API, formatage, tests *.test.ts(x)
├── data/                    # CSV (non versionné) et aliases.json optionnel
├── docs/                    # règles métier, captures d'écran
├── postman/                 # collection Postman
├── Dockerfile, docker-compose.yml, .env.example
├── run.sh, run.ps1          # démarrage sans Docker (Linux, Windows)
└── INSTALL.md               # guide d'installation détaillé
```

## Limites connues et pistes d'amélioration

- **Fautes de frappe dans les noms** : pas de rapprochement approximatif (risque de fusions à tort) ; les corrections passent par la table d'alias.
- **Données en mémoire** : un nouveau CSV demande un redémarrage. Si le volume grossit fortement, prévoir une base de données.
- **Paiements rapprochés identiques** : sur le fichier fourni, 102 paiements `Success` ont le même client et le même montant qu'un précédent, à moins de 60 secondes d'écart (231 500 FCFA). Double clic ou paiement légitime répété : ils sont comptés (seul `object_id` dédoublonne), et la règle reste à faire valider par le métier.
- **Volumes, pas revenus** : `fees` vaut 0, le chiffre d'affaires de la plateforme n'est pas calculable.
- **`run.ps1`** : relu mais jamais exécuté sur une machine Windows. `run.sh` et Docker ont été testés sous Linux.
- **Pas d'authentification** sur l'API (hors périmètre de l'énoncé) : ne pas l'exposer telle quelle sur Internet.
