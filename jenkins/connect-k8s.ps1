# Gives the Jenkins container access to the local Kubernetes cluster.
#   - Minikube (if it is running): Jenkins joins the "minikube" Docker network
#   - otherwise Docker Desktop's built-in Kubernetes (context "docker-desktop")
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

minikube status *> $null
if ($LASTEXITCODE -eq 0) {
    $ip  = (minikube ip).Trim()
    $cfg = minikube kubectl -- config view --flatten --minify
    $cfg = $cfg -replace 'server: https://[^\s]+', "server: https://${ip}:8443"
    docker network connect minikube jenkins 2>$null
    Write-Host "Jenkins -> Minikube ($ip)"
} else {
    $cfg = kubectl config view --flatten --minify --context docker-desktop
    if (-not $cfg) { Write-Host "No local Kubernetes found. Enable it in Docker Desktop > Settings > Kubernetes." -ForegroundColor Red; exit 1 }
    # Inside a container the API server is reached through host.docker.internal;
    # tls-server-name keeps the certificate check valid.
    $cfg = $cfg -replace '(\s+)server: https://[^\s]+', "`$1server: https://host.docker.internal:6443`$1tls-server-name: kubernetes.docker.internal"
    Write-Host "Jenkins -> Docker Desktop Kubernetes"
}
$cfg | Out-File -Encoding ascii kubeconfig.tmp
docker exec jenkins mkdir -p /root/.kube
docker cp kubeconfig.tmp jenkins:/root/.kube/config
Remove-Item kubeconfig.tmp
docker exec jenkins kubectl get nodes
