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

$tools = @(
    @{ id = "Docker.DockerDesktop"; name = "Docker Desktop" },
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
Write-Host "  3. Run 2-start-local-devops.ps1"
Stop-Transcript | Out-Null
Read-Host "Press Enter to close"
