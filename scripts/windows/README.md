# Running the local part on Windows

1. **`1-install-tools.ps1`**: right-click → Run with PowerShell (asks for admin). Installs Docker Desktop, Minikube, kubectl, Helm and Git with winget. Restart if asked, then open Docker Desktop once.
2. **`2-start-local-devops.ps1`**: right-click → Run with PowerShell. Starts docker compose, Minikube (app + scaling + self-healing demo), Prometheus/Grafana, Jenkins and SonarQube. The log goes to `logs\2-start-local-devops.log`.

Optional: in Jenkins (http://localhost:8080, user `admin`, password in `jenkins\.env`) add a credential **dockerhub-creds** (Docker Hub username + access token) so the pipeline also pushes to Docker Hub.
