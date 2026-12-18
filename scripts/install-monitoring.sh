#!/usr/bin/env bash
# Installs Prometheus + Grafana + Alertmanager on Minikube in the "monitoring" namespace.
set -euo pipefail
cd "$(dirname "$0")/.."

helm repo add prometheus-community https://prometheus-community.github.io/helm-charts >/dev/null
helm repo update >/dev/null

helm upgrade --install monitoring prometheus-community/kube-prometheus-stack \
  --namespace monitoring --create-namespace \
  -f k8s/monitoring/kube-prometheus-values.yaml --wait --timeout 10m

# Scrape the backend and load the alert rules
kubectl apply -f k8s/monitoring/servicemonitor-backend.yaml
kubectl apply -f k8s/monitoring/prometheusrule.yaml

# Load our dashboard (the Grafana sidecar picks it up automatically)
kubectl create configmap hackathon-dashboard -n monitoring \
  --from-file=monitoring/grafana/dashboards/hackathon-overview.json \
  --dry-run=client -o yaml | kubectl label --local -f - grafana_dashboard=1 -o yaml | kubectl apply -f -

kubectl get pods -n monitoring
echo
echo "Grafana:     $(minikube service monitoring-grafana -n monitoring --url)   (opens without login)"
echo "Prometheus:  $(minikube service monitoring-kube-prometheus-prometheus -n monitoring --url)"
