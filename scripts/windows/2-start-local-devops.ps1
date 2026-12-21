# Step 2: starts everything that runs on this PC and writes a log.
#   Right-click this file -> "Run with PowerShell"
#   - the 3-tier app with docker compose           -> http://localhost:8081
#   - Jenkins + SonarQube                          -> http://localhost:8080 , http://localhost:9000
#   - Kubernetes (kind) with the app + Grafana     -> created and updated by the Jenkins pipeline
#     app http://localhost:30080, Grafana http://localhost:32000, Prometheus http://localhost:32090
# Minikube's Windows binary fails on this PC (icacls error), so the Kubernetes cluster runs as
# kind (Kubernetes IN Docker) inside Docker Desktop, managed by Jenkins.

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot | Split-Path -Parent      # repo root
$work = Split-Path -Parent $root                                   # D:\DevOps Semester project
$log  = Join-Path $work "logs\2-start-local-devops.log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
Start-Transcript -Path $log -Force | Out-Null
function Step($t) { Write-Host ""; Write-Host "== $t" -ForegroundColor Cyan }

Step "Checking tools"
foreach ($c in "docker","git") {
    if (Get-Command $c -ErrorAction SilentlyContinue) { Write-Host "  ok  $c" } else { Write-Host "  MISSING $c (run 1-install-tools.ps1)" -ForegroundColor Red; $missing = $true }
}
if ($missing) { Stop-Transcript | Out-Null; Read-Host "Press Enter to close"; exit 1 }

Step "Waiting for Docker Desktop"
if (-not (docker info 2>$null)) {
    foreach ($exe in "D:\DevTools\DockerDesktop\Docker Desktop.exe", "C:\Program Files\Docker\Docker\Docker Desktop.exe") {
        if (Test-Path $exe) { Start-Process $exe; break }
    }
}
for ($i = 0; $i -lt 60; $i++) { docker info *> $null; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 5 }
docker version --format "Docker {{.Server.Version}}"

Step "Updating the project from GitHub"
Set-Location $root
git pull
# Re-checkout with Linux line endings for scripts that run inside containers (.gitattributes)
git rm -r -q --cached .
git reset -q --hard

Step "Module 2: running the 3 tiers with docker compose"
# Retry the build: some package downloads time out on slow connections
for ($i = 1; $i -le 3; $i++) {
    docker compose up -d --build
    if ($LASTEXITCODE -eq 0) { break }
    Write-Host "Build failed (try $i of 3), retrying in 15 seconds..." -ForegroundColor Yellow
    Start-Sleep 15
}
docker compose ps


Step "Module 5 + 8: Jenkins and SonarQube"
Set-Location (Join-Path $root "jenkins")
& .\init-env.ps1
docker compose up -d --build --force-recreate
for ($i = 0; $i -lt 60; $i++) { try { Invoke-WebRequest -UseBasicParsing http://localhost:8080/login -TimeoutSec 5 | Out-Null; break } catch { Start-Sleep 5 } }
docker exec jenkins bootstrap-sonar.sh
Set-Location $root


Step "Module 3 + 7: Kubernetes (kind) with the app, Grafana and Prometheus"
docker start hackathon-control-plane *> $null
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Kubernetes cluster started. Jenkins keeps it updated on every push to main."
} else {
    Write-Host "  No cluster yet: the next Jenkins build creates it (open http://localhost:8080, job hackathon-devops)." -ForegroundColor Yellow
}


Step "All set"
Write-Host "  App (docker compose):   http://localhost:8081"
Write-Host "  App (Kubernetes):       http://localhost:30080"
Write-Host "  Grafana (Kubernetes):   http://localhost:32000"
Write-Host "  Prometheus (Kubernetes):http://localhost:32090"
Write-Host "  Jenkins:                http://localhost:8080   (job: hackathon-devops)"
Write-Host "  SonarQube:              http://localhost:9000"
Write-Host "Log saved to $log"
Stop-Transcript | Out-Null
Read-Host "Press Enter to close"
