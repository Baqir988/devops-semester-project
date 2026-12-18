#!/usr/bin/env bash
# Demonstrates Kubernetes scaling and self-healing for the report screenshots.
# Usage: ./scripts/k8s-demo.sh scale|heal|status
set -euo pipefail
NS=hackathon

case "${1:-status}" in
  scale)
    echo "== Scaling backend from 2 to 4 replicas"
    kubectl scale deployment/backend --replicas=4 -n $NS
    kubectl rollout status deployment/backend -n $NS --timeout=180s
    kubectl get pods -n $NS -l app=backend -o wide
    echo "== Autoscaler (HPA) status"
    kubectl get hpa -n $NS
    ;;
  heal)
    POD=$(kubectl get pods -n $NS -l app=backend -o jsonpath='{.items[0].metadata.name}')
    echo "== Deleting pod $POD to simulate a crash"
    kubectl delete pod "$POD" -n $NS --wait=false
    sleep 3
    echo "== Kubernetes immediately creates a replacement pod:"
    kubectl get pods -n $NS -l app=backend
    kubectl rollout status deployment/backend -n $NS --timeout=180s
    kubectl get pods -n $NS -l app=backend
    ;;
  status)
    kubectl get all,pvc,configmap,secret -n $NS
    ;;
  *) echo "usage: $0 scale|heal|status"; exit 1 ;;
esac
