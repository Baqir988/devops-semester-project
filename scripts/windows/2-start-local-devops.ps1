# Step 2: starts everything that runs on this PC and writes a log Claude can read.
#   Right-click this file → "Run with PowerShell"
#   - the 3-tier app with docker compose           → http://localhost:8081
#   - Minikube with the app (namespace hackathon)  → printed at the end
#   - Prometheus + Grafana on Minikube (namespace monitoring)
#   - Jenkins + SonarQube                          → http://localhost:8080 , http://localhost:9000

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot | Split-Path -Parent      # repo root
$work = Split-Path -Parent $root                                   # D:\DevOps Semester project
$log  = Join-Path $work "logs\2-start-local-devops.log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
Start-Transcript -Path $log -Force | Out-Null
$sys = "$env:SystemRoot\System32;$env:SystemRoot;$env:SystemRoot\System32\Wbem;$env:SystemRoot\System32\WindowsPowerShell\v1.0;$env:SystemRoot\System32\OpenSSH"
# Always keep System32 first: minikube calls icacls.exe (kubernetes/minikube#18725)
function Reset-Path { $env:Path = $sys + ";" + [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") }
Reset-Path
# Minikube's cluster disk lives inside Docker (already on D:). Its small home folder (~1 GB)
# stays in the default place: Windows refused to set SSH-key permissions under D:\DevTools\minikube.
if (Test-Path "D:\DevTools\minikube\profiles\minikube") {
    Write-Host "Removing the earlier failed Minikube attempt..."
    $env:MINIKUBE_HOME = "D:\DevTools\minikube"; minikube delete 2>$null
    Remove-Item -Recurse -Force "D:\DevTools\minikube" -ErrorAction SilentlyContinue
}
Remove-Item Env:MINIKUBE_HOME -ErrorAction SilentlyContinue
[Environment]::SetEnvironmentVariable("MINIKUBE_HOME", $null, "User")

function Step($t) { Write-Host ""; Write-Host "== $t" -ForegroundColor Cyan }

Step "Installing per-user tools if missing (kubectl, Helm)"
foreach ($t in @(@{ cmd = "kubectl"; id = "Kubernetes.kubectl" }, @{ cmd = "helm"; id = "Helm.Helm" })) {
    if (-not (Get-Command $t.cmd -ErrorAction SilentlyContinue)) {
        winget install --id $t.id -e --silent --scope user --accept-package-agreements --accept-source-agreements
    }
}
Reset-Path
# Docker Desktop ships kubectl too; use it if winget's copy is not on PATH yet
if (-not (Get-Command kubectl -ErrorAction SilentlyContinue)) {
    $env:Path += ";D:\DevTools\DockerDesktop\resources\bin;C:\Program Files\Docker\Docker\resources\bin"
}
$links = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links"
if (Test-Path $links) { $env:Path += ";$links" }

Step "Checking tools"
foreach ($c in "docker","minikube","kubectl","helm","git") {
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

Step "Module 3: starting Kubernetes (Minikube, or Docker Desktop Kubernetes as fallback)"
minikube status *> $null
if ($LASTEXITCODE -ne 0) {
    minikube delete 2>$null
    $mkLog = Join-Path $work "logs\minikube-start.log"
    minikube start --driver=docker --cpus=4 --memory=8g --disk-size=20g --alsologtostderr -v=1 2> $mkLog
}
minikube status *> $null
$useMinikube = ($LASTEXITCODE -eq 0)
if ($useMinikube) {
    minikube addons enable metrics-server
} else {
    Write-Host "Minikube could not start on this PC; using Docker Desktop's built-in Kubernetes instead." -ForegroundColor Yellow
    kubectl config use-context docker-desktop
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Turn on Kubernetes: Docker Desktop > Settings > Kubernetes > Enable Kubernetes > Apply, then run this script again." -ForegroundColor Red
        Stop-Transcript | Out-Null; Read-Host "Press Enter to close"; exit 1
    }
    # metrics-server is needed by the HorizontalPodAutoscaler
    kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
    kubectl patch deployment metrics-server -n kube-system --type=json -p '[{\"op\":\"add\",\"path\":\"/spec/template/spec/containers/0/args/-\",\"value\":\"--kubelet-insecure-tls\"}]'
}
kubectl get nodes

Step "Deploying the app to Kubernetes"
# Reuse the images docker compose just built
docker tag hackathon-frontend:local bunnyistekken/hackathon-frontend:local
docker tag hackathon-backend:local  bunnyistekken/hackathon-backend:local
if ($useMinikube) {
    minikube image load bunnyistekken/hackathon-frontend:local
    minikube image load bunnyistekken/hackathon-backend:local
}
$tmp = Join-Path $env:TEMP "k8s-deploy"
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
Copy-Item -Recurse k8s $tmp
Get-ChildItem "$tmp\*.yaml" | ForEach-Object {
    (Get-Content $_) -replace 'IMAGE_TAG','local' -replace 'imagePullPolicy: Always','imagePullPolicy: IfNotPresent' | Set-Content $_
}
kubectl apply -k $tmp
kubectl rollout status deployment/mysql    -n hackathon --timeout=300s
kubectl rollout status deployment/backend  -n hackathon --timeout=300s
kubectl rollout status deployment/frontend -n hackathon --timeout=180s
kubectl get all,pvc,configmap,secret,hpa -n hackathon

Step "Module 3 demo: scaling (2 -> 4 backend pods)"
kubectl scale deployment/backend --replicas=4 -n hackathon
kubectl rollout status deployment/backend -n hackathon --timeout=180s
kubectl get pods -n hackathon -l app=backend -o wide

Step "Module 3 demo: self-healing (delete a pod, Kubernetes recreates it)"
$pod = kubectl get pods -n hackathon -l app=backend -o jsonpath='{.items[0].metadata.name}'
kubectl delete pod $pod -n hackathon --wait=false
Start-Sleep 3
kubectl get pods -n hackathon -l app=backend
kubectl rollout status deployment/backend -n hackathon --timeout=180s
kubectl get pods -n hackathon -l app=backend

Step "Module 7: Prometheus + Grafana in the monitoring namespace"
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts 2>$null
helm repo update
helm upgrade --install monitoring prometheus-community/kube-prometheus-stack --namespace monitoring --create-namespace -f k8s/monitoring/kube-prometheus-values.yaml --wait --timeout 15m
kubectl apply -f k8s/monitoring/servicemonitor-backend.yaml
kubectl apply -f k8s/monitoring/prometheusrule.yaml
kubectl create configmap hackathon-dashboard -n monitoring --from-file=monitoring/grafana/dashboards/hackathon-overview.json --dry-run=client -o yaml | kubectl apply -f -
kubectl label configmap hackathon-dashboard -n monitoring grafana_dashboard=1 --overwrite
kubectl get pods -n monitoring

Step "Module 5 + 8: Jenkins and SonarQube"
Set-Location (Join-Path $root "jenkins")
& .\init-env.ps1
docker compose up -d --build --force-recreate
for ($i = 0; $i -lt 60; $i++) { try { Invoke-WebRequest -UseBasicParsing http://localhost:8080/login -TimeoutSec 5 | Out-Null; break } catch { Start-Sleep 5 } }
docker exec jenkins bootstrap-sonar.sh
& .\connect-k8s.ps1
Set-Location $root

Step "Port-forwards for the browser (kept open in the background)"
Start-Process -WindowStyle Minimized kubectl -ArgumentList "port-forward -n hackathon svc/frontend 30080:80"
Start-Process -WindowStyle Minimized kubectl -ArgumentList "port-forward -n monitoring svc/monitoring-grafana 32000:80"
Start-Process -WindowStyle Minimized kubectl -ArgumentList "port-forward -n monitoring svc/monitoring-kube-prometheus-prometheus 32090:9090"

Step "All set"
Write-Host "  App (docker compose):   http://localhost:8081"
Write-Host "  App (Kubernetes):       http://localhost:30080"
Write-Host "  Grafana (Kubernetes):   http://localhost:32000"
Write-Host "  Prometheus (Kubernetes):http://localhost:32090"
Write-Host "  Jenkins:                http://localhost:8080   (job: hackathon-devops)"
Write-Host "  SonarQube:              http://localhost:9000"
Write-Host "Log saved to $log"
Stop-Transcript | Out-Null
Read-Host "Press Enter to close (the port-forward windows must stay open)"
