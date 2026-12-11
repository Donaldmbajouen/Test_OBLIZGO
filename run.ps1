# Plan B sans Docker (Windows PowerShell).
# Verifie Python 3.11+ et Node 20+, cree un venv, installe les dependances,
# construit le front, puis lance l'application sur http://localhost:8000.
#
# Si PowerShell refuse d'executer le script :
#   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
$ErrorActionPreference = "Stop"

# Toujours travailler depuis la racine du projet
Set-Location $PSScriptRoot

$Port = if ($env:PORT) { $env:PORT } else { "8000" }
# 0.0.0.0 = joignable depuis le reseau local (test sur mobile) ; $env:HOST="127.0.0.1" = acces local uniquement
# ($Host est une variable reservee de PowerShell, d'ou le nom $BindHost)
$BindHost = if ($env:HOST) { $env:HOST } else { "0.0.0.0" }

function Fail($message) {
    Write-Host "ERREUR : $message" -ForegroundColor Red
    exit 1
}

# Les programmes natifs (pip, npm...) ne declenchent pas $ErrorActionPreference :
# on verifie leur code retour apres chaque appel.
function Check($step) {
    if ($LASTEXITCODE -ne 0) { Fail "$step a echoue (code $LASTEXITCODE)." }
}

# --- 1. Prerequis ---
# Python : on essaie le lanceur "py -3" (installation officielle), puis "python".
$pythonCmd = $null
foreach ($candidate in @(@("py", "-3"), @("python"))) {
    $exe = $candidate[0]
    if (-not (Get-Command $exe -ErrorAction SilentlyContinue)) { continue }
    $extra = @($candidate | Select-Object -Skip 1)
    # try/catch : l'alias "python" du Microsoft Store peut produire une erreur au lieu d'un code retour
    try {
        & $exe @extra -c "import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)" 2>$null
        if ($LASTEXITCODE -eq 0) { $pythonCmd = $candidate; break }
    }
    catch { continue }
}
if (-not $pythonCmd) { Fail "Python 3.11+ introuvable. Installer : winget install Python.Python.3.11" }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail "Node.js 20+ introuvable. Installer : winget install OpenJS.NodeJS.LTS" }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Fail "npm introuvable (installe avec Node.js)." }
$nodeMajor = [int]((node -p "process.versions.node.split('.')[0]").Trim())
if ($nodeMajor -lt 20) { Fail "Node 20+ requis, version detectee : $(node --version)." }

$pyExe = $pythonCmd[0]
$pyArgs = @($pythonCmd | Select-Object -Skip 1)
Write-Host "Python : $(& $pyExe @pyArgs --version) | Node : $(node --version)"

# --- 2. Backend : venv + dependances ---
if (-not (Test-Path ".venv")) {
    Write-Host "Creation de l'environnement virtuel .venv ..."
    & $pyExe @pyArgs -m venv .venv
    Check "La creation du venv"
}
$venvPython = ".venv\Scripts\python.exe"
& $venvPython -m pip install --quiet --disable-pip-version-check -r backend\requirements.txt
Check "L'installation des dependances Python"

# --- 3. Frontend : dependances + build ---
Write-Host "Construction du front ..."
Push-Location frontend
try {
    npm ci --no-audit --no-fund
    Check "npm ci"
    npm run build
    Check "npm run build"
}
finally {
    Pop-Location
}

# --- 4. Lancement ---
if (-not (Test-Path "data\transactions.csv")) {
    Write-Host "Attention : data\transactions.csv est absent (l'API demarre quand meme)." -ForegroundColor Yellow
}
Write-Host "Application disponible sur http://localhost:$Port"
& $venvPython -m uvicorn app.main:app --app-dir backend --host $BindHost --port $Port
