# Step 1 (run once, as Administrator): installs the local DevOps tools with winget.
#   Right-click this file → "Run with PowerShell"   (accept the admin prompt)
# After it finishes: restart Windows if asked, then open Docker Desktop once and accept its terms.

$ErrorActionPreference = "Continue"
if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit
}

$log = Join-Path $PSScriptRoot "1-install-tools.log"
Start-Transcript -Path $log -Force | Out-Null

Write-Host "== Enabling WSL 2 (needed by Docker Desktop)" -ForegroundColor Cyan
wsl --install --no-distribution 2>$null
wsl --update 2>$null

# C: is small on this PC, so Docker Desktop and all its images/containers go to D:
$dockerDir  = "D:\DevTools\DockerDesktop"
$dockerData = "D:\DevTools\DockerData"
$minikube   = "D:\DevTools\minikube"
New-Item -ItemType Directory -Force $dockerDir, $dockerData, $minikube | Out-Null

Write-Host "== Installing Docker Desktop to $dockerDir (data in $dockerData)" -ForegroundColor Cyan
winget install --id Docker.DockerDesktop -e --silent --accept-package-agreements --accept-source-agreements `
    --override "install --quiet --accept-license --installation-dir=$dockerDir --wsl-default-data-root=$dockerData"

# Minikube keeps its cluster in MINIKUBE_HOME, so put it on D: as well
[Environment]::SetEnvironmentVariable("MINIKUBE_HOME", $minikube, "User")

$tools = @(
    @{ id = "Kubernetes.minikube";  name = "Minikube" },
    @{ id = "Kubernetes.kubectl";   name = "kubectl" },
    @{ id = "Helm.Helm";            name = "Helm" },
    @{ id = "Git.Git";              name = "Git" }
)
foreach ($t in $tools) {
    Write-Host "== Installing $($t.name)" -ForegroundColor Cyan
    winget install --id $t.id -e --silent --accept-package-agreements --accept-source-agreements
}

Write-Host ""
Write-Host "Done. Next:" -ForegroundColor Green
Write-Host "  1. Restart Windows if Docker Desktop asked for it."
Write-Host "  2. Open Docker Desktop once and wait until it says 'Engine running'."
Write-Host "     Check Settings > Resources > Advanced: 'Disk image location' should be D:\DevTools\DockerData"
Write-Host "  3. Run 2-start-local-devops.ps1"
Stop-Transcript | Out-Null
Read-Host "Press Enter to close"
