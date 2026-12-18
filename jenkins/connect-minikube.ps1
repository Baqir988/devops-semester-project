# Gives the Jenkins container access to Minikube (run after "minikube start --driver=docker").
# Writes a kubeconfig with embedded certificates that points at Minikube's address on the
# shared "minikube" Docker network, and copies it into the Jenkins container.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$ip = (minikube ip).Trim()
$cfg = minikube kubectl -- config view --flatten --minify
$cfg = $cfg -replace 'server: https://[^\s]+', "server: https://${ip}:8443"
$cfg | Out-File -Encoding ascii kubeconfig.tmp
docker exec jenkins mkdir -p /root/.kube
docker cp kubeconfig.tmp jenkins:/root/.kube/config
Remove-Item kubeconfig.tmp
docker exec jenkins kubectl get nodes
