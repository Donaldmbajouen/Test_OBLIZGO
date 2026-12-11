# Installation et lancement

Lancer l'application sur **Linux (Debian, Ubuntu, Mint)** ou **Windows 10/11**, avec **Docker** (recommandé : rien d'autre à installer) ou **sans Docker** (Python 3.11+ et Node 20+).

## 1. Préparer

1. **Déposer le CSV** sous le nom exact `data/transactions.csv` (dossier `data/` à la racine du projet).
2. **Ouvrir un terminal à la racine du projet** (le dossier qui contient `docker-compose.yml`).
3. **Date de référence (facultatif).** Les données s'arrêtent le **11/12/2026**, alors que l'application prend par défaut la date du jour. Lancée plus tard, *Today* et *Yesterday* seraient vides. Ajouter `REFERENCE_DATE=2026-12-11` au lancement fixe « aujourd'hui » à la fin des données.

## 2. Linux (Debian, Ubuntu, Mint)

### Avec Docker

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2
sudo usermod -aG docker "$USER"          # permet d'utiliser docker sans sudo
```

Rouvrir la session (pour appliquer le groupe), puis :

```bash
REFERENCE_DATE=2026-12-11 docker compose up --build
```

Le premier lancement prend 2 à 5 minutes (compilation du front, dépendances). Sur **Debian 12**, `docker-compose-v2` n'existe pas dans apt : suivre <https://docs.docker.com/engine/install/debian/>.

### Sans Docker

```bash
sudo apt update && sudo apt install -y python3 python3-venv python3-pip curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs
python3 --version && node --version      # Python 3.11+ et Node v20+ attendus
```

**Ubuntu 22.04 et Mint 21** fournissent Python 3.10 (trop ancien) : installer d'abord 3.11 avec  
`sudo add-apt-repository ppa:deadsnakes/ppa && sudo apt update && sudo apt install -y python3.11 python3.11-venv`

```bash
REFERENCE_DATE=2026-12-11 ./run.sh
```

`run.sh` vérifie les prérequis, crée `.venv`, installe les dépendances, compile le front et démarre l'application (quelques minutes la première fois).

## 3. Windows 10/11

### Avec Docker Desktop

1. Installer [Docker Desktop](https://www.docker.com/products/docker-desktop/) avec l'option **WSL 2** (si Windows demande WSL : `wsl --install` dans PowerShell administrateur, puis redémarrer).
2. Lancer Docker Desktop et attendre l'état **« Running »**.
3. Dans PowerShell, à la racine du projet :

```powershell
$env:REFERENCE_DATE="2026-12-11"
docker compose up --build
```

### Sans Docker

1. Installer **Python 3.11+** depuis [python.org](https://www.python.org/downloads/windows/) en **cochant « Add python.exe to PATH »**, et **Node 20 LTS+** depuis [nodejs.org](https://nodejs.org/). Rouvrir PowerShell.
2. Dans PowerShell, à la racine du projet :

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
$env:REFERENCE_DATE="2026-12-11"
.\run.ps1
```

`-Scope Process` autorise les scripts pour cette fenêtre seulement : rien n'est modifié durablement.

> `run.ps1` n'a pas été exécuté sur une machine Windows par l'auteur (relu seulement). En cas de blocage, utiliser Docker.

## 4. Vérifier

Ouvrir **http://localhost:8000** (interface). Aussi : `/docs` (Swagger) et `/api/health` (doit afficher `"data_loaded": true`).

Valeurs attendues avec le fichier fourni et `REFERENCE_DATE=2026-12-11` :

| Période | Transactions | Total (FCFA) | N°1 |
|---|---:|---:|---|
| Today | 45 | 141 278 | ORBIT NETWORK |
| Yesterday | 335 | 1 275 150 | MBAPPE CABLE |
| Last week | 2 955 | 11 426 244 | MBAPPE CABLE |
| Last 28 days | 10 729 | 41 003 118 | MBAPPE CABLE |

**Arrêter** : `Ctrl+C` (avec Docker, puis `docker compose down`). **Relancer** : la même commande.

## 5. Dépannage

| Symptôme | Cause et solution |
|---|---|
| « Données non chargées » | CSV absent ou mal nommé : vérifier `data/transactions.csv`, puis relancer. **Windows** : l'Explorateur masque les extensions, le fichier peut s'appeler `transactions.csv.txt` |
| *Today* / *Yesterday* vides | La date du jour dépasse la fin des données : relancer avec `REFERENCE_DATE=2026-12-11` |
| Port 8000 occupé | Sans Docker : `PORT=8001 ./run.sh` (Windows : `$env:PORT=8001`). Avec Docker : mettre `"8001:8000"` dans `docker-compose.yml` |
| `permission denied ... docker.sock` (Linux) | Utilisateur absent du groupe `docker` : refaire `usermod` puis rouvrir la session, ou préfixer par `sudo` |
| `Cannot connect to the Docker daemon` | Linux : `sudo systemctl start docker`. Windows : démarrer Docker Desktop |
| `Python 3.11+ introuvable` (Ubuntu 22.04, Mint 21) | Installer `python3.11` via le PPA (section 2) |
| `Le module venv manque` (Linux) | Lancer la commande `sudo apt install python3.X-venv` indiquée par le message |
| `Node 20+ requis` ou `introuvable` | Installer Node 20 ou plus (sections 2 et 3) |
| `./run.sh: Permission denied` ou `bad interpreter ^M` | `bash run.sh` ; si `^M`, convertir les fins de ligne : `sed -i 's/\r$//' run.sh Dockerfile` |
| « l'exécution de scripts est désactivée » (Windows) | Lancer `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` dans la même fenêtre |
| Python introuvable ou Microsoft Store qui s'ouvre (Windows) | Faux `python.exe` du Store : installer Python depuis python.org, ou désactiver l'alias dans *Paramètres, Applications, Alias d'exécution* |

Configuration complète (variables, alias), API, tests et règles métier : [README](README.md).
