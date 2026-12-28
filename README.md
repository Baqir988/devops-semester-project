# Hackathon Event Management System: DevOps Semester Project

A 3-tier web app (**Nginx frontend → Node.js API → MySQL**) with a complete DevOps setup built around it:
version control, containers, Kubernetes, infrastructure as code, configuration management,
CI/CD, automated UI testing, security scanning and monitoring.

![Architecture](docs/architecture.png)

| Module | Tools used | Where |
|---|---|---|
| 1. Version control | Git, GitHub (main / dev / feature branches, pull requests) | this repo |
| 2. Containerization | Docker, Docker Compose, Amazon ECR, Docker Hub, AWS EC2, AWS ECS (Fargate) | `frontend/`, `backend/`, `docker-compose*.yml`, `terraform/ecs.tf` |
| 3. Orchestration | Kubernetes, Minikube (Deployments, Services, ConfigMap, Secret, PVC, HPA) | `k8s/`, `scripts/k8s-demo.sh` |
| 4. Automation | Terraform (VPC, subnets, security groups, EC2, ECR, ECS, IAM, budget), Ansible (4 roles) | `terraform/`, `ansible/` |
| 5. CI/CD | GitHub Actions, Jenkins (configuration as code) | `.github/workflows/ci-cd.yml`, `Jenkinsfile`, `jenkins/` |
| 6. Testing | Playwright, Selenium, Pylenium | `tests/` |
| 7. Monitoring | Prometheus, Grafana, Alertmanager, node_exporter, cAdvisor | `monitoring/`, `ansible/roles/monitoring/`, `k8s/monitoring/` |
| 8. DevSecOps | SonarQube, Trivy | pipeline stages, `sonar-project.properties`, `scripts/sonar-quality-check.sh` |

---

## 1. The application

| Tier | Technology | Container | Port |
|---|---|---|---|
| Presentation | 6 HTML/CSS/JS pages served by Nginx (Alpine), with a strict Content-Security-Policy | `hackathon-frontend` | 80 (8081 locally) |
| Application | Node.js 22 + Express REST API, Prometheus metrics | `hackathon-backend` | 5000 |
| Data | MySQL 8.4 (tables: teams, scores, schedule_items, announcements) with a persistent volume | `mysql` | 3306 |

**Pages**

| Page | What it does |
|---|---|
| Dashboard (`/`) | Countdown to the event, live numbers, top teams, teams per track, next events, announcements |
| Teams (`/teams.html`) | Register a team with a track, search and filter, edit, delete |
| Judging (`/judging.html`) | Judges score a team 1–10 on innovation, technical depth and presentation (one score per judge per team) |
| Leaderboard (`/leaderboard.html`) | Podium and full ranking by average score out of 30, filter by track |
| Schedule (`/schedule.html`) | Event timeline and announcements; organisers add and remove items |
| DevOps (`/devops.html`) | Live status of the 3 tiers, build version, which container or pod answered, links to Jenkins, SonarQube, Grafana, Prometheus, GitHub and AWS |

**API**

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health`, `/api/info`, `/api/stats`, `/api/tracks` | health check, version and host, dashboard numbers, track list |
| GET, POST | `/api/teams` (`?search=&track=`) | list and register teams |
| GET, PUT, DELETE | `/api/teams/:id` | one team with its scores, edit, delete |
| GET, POST | `/api/scores` | judge scores |
| GET | `/api/leaderboard` | ranking |
| GET, POST, DELETE | `/api/schedule`, `/api/announcements` | schedule and announcements |
| GET | `/metrics` | Prometheus metrics, incl. `hackathon_teams_by_track`, `hackathon_scores_submitted`, `hackathon_average_score`, `hackathon_actions_total` |

The backend creates and upgrades its tables on start, so an existing database from the first version keeps its teams.

### Run it locally

```bash
docker compose up -d --build        # open http://localhost:8081
docker compose ps
docker compose down -v              # stop and delete data
```

## 2. Version control workflow

- `main`: released code. Every merge builds, scans, pushes to ECR and deploys.
- `dev`: integration branch.
- `feature/*`: one branch per module, merged into `dev` through a **pull request** after the pipeline passes.

See the [closed pull requests](https://github.com/Baqir988/devops-semester-project/pulls?q=is%3Apr) for the history of each module.

## 3. Kubernetes (Minikube)

```bash
minikube start --driver=docker --cpus=4 --memory=6g
minikube addons enable metrics-server
# use the latest images from Docker Hub (Jenkins does this automatically per build)
rm -rf /tmp/k8s && cp -r k8s /tmp/k8s && sed -i "s/IMAGE_TAG/latest/g" /tmp/k8s/*.yaml
kubectl apply -k /tmp/k8s
kubectl get all -n hackathon
minikube service frontend -n hackathon --url

./scripts/k8s-demo.sh scale   # 2 → 4 backend replicas, shows the HPA
./scripts/k8s-demo.sh heal    # deletes a pod; Kubernetes recreates it
```

| Object | File |
|---|---|
| Namespace | `namespace.yaml` |
| Deployments (frontend ×2, backend ×2, mysql ×1) | `*-deployment.yaml` |
| Services (NodePort 30080 for the website) | `*-service.yaml` |
| ConfigMap (DB host, ports) | `backend-configmap.yaml` |
| Secret (DB credentials) | `mysql-secret.yaml` |
| PersistentVolumeClaim (MySQL data) | `mysql-pvc.yaml` |
| HorizontalPodAutoscaler (backend 2 to 5 pods at 70% CPU) | `backend-hpa.yaml` |

## 4. Infrastructure as code and configuration management

**Terraform** (`terraform/`) creates everything on AWS (`ap-southeast-2`): VPC, 2 public subnets, internet gateway,
security groups, the **app** EC2 server, a **separate monitoring** EC2 server, ECR repositories, an ECS cluster and Fargate task,
IAM roles (including the GitHub Actions OIDC role, so **no AWS access keys exist anywhere**) and a $20 budget alarm.

**Ansible** (`ansible/`) configures both servers. Nothing is set up by hand:

| Role | What it does |
|---|---|
| `common` | packages, timezone, `deploy` user, hostname |
| `docker` | Docker Engine + Compose plugin, log rotation |
| `app` | AWS CLI, generated DB passwords, production compose file, `deploy.sh` (pulls from ECR), node_exporter, cAdvisor |
| `monitoring` | Prometheus, Alertmanager, Grafana with provisioned dashboard and alerts |

Both run from **AWS CloudShell** (already logged in, so no keys needed):

```bash
cd terraform && terraform init && terraform apply -var alert_email=you@example.com
cd ../ansible && ansible-playbook site.yml
terraform output        # website, Grafana and Prometheus URLs
```

Clean up afterwards with `terraform destroy` (stops all AWS charges).

## 5. CI/CD pipeline

Both pipelines run the same stages, and **any failing stage stops the pipeline**:

```
Checkout → SonarQube → Build images → UI tests → Trivy → Push images → Deploy
```

**GitHub Actions** (`.github/workflows/ci-cd.yml`) runs on every push and pull request:

| Job | Details |
|---|---|
| IaC checks | `terraform fmt/validate`, `ansible-lint`, `kubeconform` |
| SonarQube | SonarQube server runs as a service container; fails on critical bugs or vulnerabilities |
| Build, test, scan | builds images, starts the stack, runs Playwright + Selenium, Trivy (fails on fixable CRITICAL CVEs) |
| Deploy to Kubernetes | Minikube inside the runner: deploy, smoke test, scaling and self-healing demo |
| Push to ECR | `main` only, OIDC login, tags `<build number>` and `latest` |
| Deploy to EC2 | AWS SSM runs `deploy.sh <build>` on the app server, then a health check |
| Deploy to ECS | rolls the Fargate service (when `DEPLOY_ECS=true`) |

**Jenkins** (`Jenkinsfile`, `jenkins/`) runs locally with SonarQube, fully configured as code (JCasC + Job DSL). It polls `main` every 2 minutes and runs these stages:

`Checkout → SonarQube Analysis → Build Docker Images → UI Tests (Playwright) → Trivy Image Scan → Push to Docker Hub → Kubernetes Cluster (kind) → Deploy to Kubernetes → Verify: Scaling + Self-healing → Monitoring (Prometheus + Grafana)`

The pipeline creates its own local Kubernetes cluster with [kind](https://kind.sigs.k8s.io/) (Kubernetes in Docker, config in `jenkins/kind-cluster.yaml`), loads the build's images into it, deploys, scales the backend, deletes a pod to show self-healing, and installs kube-prometheus-stack. Published on the PC:

| What | URL |
|---|---|
| Jenkins | http://localhost:8080/job/hackathon-devops/ |
| SonarQube | http://localhost:9000/dashboard?id=hackathon-devops |
| App on Kubernetes | http://localhost:30080 |
| Grafana on Kubernetes | http://localhost:32000/d/hackathon-overview |
| Prometheus on Kubernetes | http://localhost:32090 |

```bash
cd jenkins && ./init-env.sh            # or init-env.ps1 on Windows (random admin password in jenkins/.env)
docker compose up -d --build           # Jenkins :8080, SonarQube :9000
docker exec jenkins bootstrap-sonar.sh # one-time SonarQube token
```

On Windows, `scripts/windows/2-start-local-devops.ps1` does all of this. Add a Jenkins credential `dockerhub-creds` (Docker Hub user + access token) to enable the Docker Hub push; without it the stage is skipped.

## 6. Automated UI tests

| Tool | Tests |
|---|---|
| Playwright | page + API health, register team, list, stats, duplicate name, delete, `/metrics` |
| Selenium | register a team and see it in the list |
| Pylenium | same flow with Pylenium |

Details in [`tests/README.md`](tests/README.md).

## 7. Monitoring and alerts

Monitoring runs **separately from CI/CD**: on its own EC2 server on AWS, and in its own `monitoring` namespace on the local Kubernetes cluster.

- **Prometheus** scrapes backend `/metrics` (request count, response time, DB status), node_exporter (CPU, memory, disk) and cAdvisor (container health).
- **Grafana** dashboard `Hackathon App: Overview` (`monitoring/grafana/dashboards/`) is provisioned from code and opens without login (read-only).
- **Alerts** (`monitoring/prometheus/alert-rules.yml`): BackendDown, DatabaseDisconnected, HighCPU (>80% for 2 min), HighMemory, HighErrorRate, SlowResponses.

## 8. DevSecOps

- **SonarQube** checks code quality, bugs and security issues. `scripts/sonar-quality-check.sh` fails the build on critical bugs or vulnerabilities and saves the report.
- **Trivy** scans both images. Fixable CRITICAL CVEs fail the build. On the first run it blocked an `nginx` CVE; the frontend was moved to Alpine's patched nginx package (see PR #7).
- No secrets in Git: AWS uses OIDC, DB/Grafana/Jenkins passwords are generated at run time, and state, keys and `.env` files are git-ignored.

## Live environment (AWS, ap-southeast-2)

| What | URL |
|---|---|
| Website (EC2) | http://3.27.213.250 |
| Grafana (monitoring server) | http://16.176.167.147:3000 |
| Prometheus | http://16.176.167.147:9090 |

Run `terraform destroy` in `terraform/` when the project has been graded, to stop all AWS charges.

## Screenshots

All taken from the running project (full size in [`docs/screenshots/`](docs/screenshots/)).

| What it shows | Screenshot |
|---|---|
| App running on AWS EC2 (deployed by the pipeline) | ![](docs/screenshots/01-app-running-on-aws-ec2.jpg) |
| Grafana dashboard: application metrics | ![](docs/screenshots/02-grafana-dashboard-application.jpg) |
| Pull requests: every module merged through a PR | ![](docs/screenshots/03-github-pull-requests.jpg) |
| GitHub Actions pipeline: all stages green | ![](docs/screenshots/04-github-actions-pipeline-success.jpg) |
| Playwright UI tests passing in CI | ![](docs/screenshots/05-playwright-ui-tests-passed.jpg) |
| Trivy: no CRITICAL vulnerabilities | ![](docs/screenshots/06-trivy-scan-no-critical-vulnerabilities.jpg) |
| Trivy blocking a build with CRITICAL CVEs (security gate working) | ![](docs/screenshots/07-trivy-blocked-build-critical-cves.jpg) |
| Same app running on AWS ECS Fargate | ![](docs/screenshots/08-app-running-on-aws-ecs-fargate.jpg) |
| ECS Fargate service running | ![](docs/screenshots/09-aws-ecs-fargate-service-running.jpg) |
| EC2 servers created by Terraform | ![](docs/screenshots/10-aws-ec2-instances-created-by-terraform.jpg) |
| Images pushed to Amazon ECR by the pipeline | ![](docs/screenshots/11-aws-ecr-images-pushed-by-pipeline.jpg) |
| Grafana: server and container metrics | ![](docs/screenshots/12-grafana-servers-and-containers.jpg) |
| Prometheus alert rules | ![](docs/screenshots/13-prometheus-alert-rules.jpg) |
| Prometheus targets: all UP | ![](docs/screenshots/14-prometheus-targets-all-up.jpg) |
| BackendDown alert firing (backend stopped on purpose) | ![](docs/screenshots/15-alert-backenddown-firing.jpg) |
| Grafana showing the outage and firing alert | ![](docs/screenshots/16-grafana-shows-backend-down-alert.jpg) |
| Kubernetes scaling (2 to 4 pods) and self-healing | ![](docs/screenshots/17-kubernetes-scaling-and-self-healing.jpg) |
| Kubernetes pods, services and deployments | ![](docs/screenshots/18-kubernetes-pods-and-services.jpg) |
| SonarQube quality gate passed | ![](docs/screenshots/19-sonarqube-quality-gate-passed.jpg) |

## Repository layout

```
backend/            Node.js API + Dockerfile
frontend/           Static site, Nginx template + Dockerfile
k8s/                Kubernetes manifests (+ monitoring/ for Prometheus/Grafana)
terraform/          AWS infrastructure
ansible/            Server configuration (roles: common, docker, app, monitoring)
monitoring/         Grafana dashboard + Prometheus alert rules (shared)
jenkins/            Jenkins + SonarQube as code
tests/              Playwright, Selenium, Pylenium
scripts/            k8s demo, monitoring install, SonarQube gate
.github/workflows/  GitHub Actions pipeline
docs/               Architecture diagram and screenshots
```
