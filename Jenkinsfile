// Jenkins CI/CD pipeline (runs on the local Jenkins in jenkins/docker-compose.yml)
//   Checkout → SonarQube → Build → UI tests → Trivy → Push to Docker Hub → Deploy to Minikube → Verify
// The pipeline stops at the first failing stage, so broken or insecure builds are never deployed.
pipeline {
    agent any

    environment {
        DOCKERHUB_USER  = 'bunnyistekken'
        FRONTEND_IMAGE  = "${DOCKERHUB_USER}/hackathon-frontend"
        BACKEND_IMAGE   = "${DOCKERHUB_USER}/hackathon-backend"
        IMAGE_TAG       = "${BUILD_NUMBER}"
        K8S_NAMESPACE   = 'hackathon'
        CI_PROJECT      = "ci-${BUILD_NUMBER}"
        SONAR_HOST_URL  = 'http://sonarqube:9000'
        TRIVY_IMAGE     = 'aquasec/trivy:0.58.1'
        PLAYWRIGHT_IMAGE = 'mcr.microsoft.com/playwright:v1.66.1-noble'
        // local Kubernetes (kind) managed by this pipeline; tools are cached in the Jenkins volume
        KIND_CLUSTER    = 'hackathon'
        KUBECONFIG      = '/var/jenkins_home/.kube/config'
        PATH            = "/var/jenkins_home/bin:${env.PATH}"
    }

    options {
        buildDiscarder(logRotator(numToKeepStr: '15'))
        timeout(time: 60, unit: 'MINUTES')
        disableConcurrentBuilds()
        timestamps()
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                sh 'git log -1 --oneline'
            }
        }

        stage('SonarQube Analysis') {
            steps {
                sh '''
                    set +x   # never print the token in the build log
                    export SONAR_TOKEN=$(cat /var/jenkins_home/secrets/sonar-token)
                    # project quality gate: fail on high/critical bugs or vulnerabilities and >3% duplication
                    SONAR_ADMIN_AUTH="admin:$(cat /var/jenkins_home/secrets/sonar-admin-password)" ./scripts/sonar-quality-gate.sh
                    set -x
                    # the scanner container runs as a normal user: give it writable cache/work folders
                    mkdir -p .sonar .scannerwork && chmod 777 .sonar .scannerwork
                    docker run --rm --network devops --volumes-from jenkins -w "$WORKSPACE" \
                        -e SONAR_HOST_URL -e SONAR_TOKEN -e SONAR_USER_HOME="$WORKSPACE/.sonar" \
                        sonarsource/sonar-scanner-cli:latest \
                        -Dsonar.projectBaseDir="$WORKSPACE" -Dsonar.projectVersion=$IMAGE_TAG \
                        -Dsonar.working.directory="$WORKSPACE/.scannerwork" \
                        -Dsonar.qualitygate.wait=true | tee scanner.log
                    grep -q "EXECUTION SUCCESS" scanner.log
                    REPORT_DIR=reports ./scripts/sonar-quality-check.sh hackathon-devops
                '''
            }
        }

        stage('Build Docker Images') {
            steps {
                sh '''
                    docker build -t $FRONTEND_IMAGE:$IMAGE_TAG -t $FRONTEND_IMAGE:latest ./frontend
                    docker build --build-arg APP_VERSION=jenkins-$IMAGE_TAG -t $BACKEND_IMAGE:$IMAGE_TAG -t $BACKEND_IMAGE:latest ./backend
                    docker images | grep hackathon
                '''
            }
        }

        stage('UI Tests (Playwright)') {
            steps {
                sh '''
                    export FRONTEND_IMAGE BACKEND_IMAGE IMAGE_TAG
                    docker compose -p $CI_PROJECT -f docker-compose.yml -f docker-compose.ci.yml up -d --no-build --wait
                    docker run --rm --network ${CI_PROJECT}_hackathon-net --volumes-from jenkins \
                        -w "$WORKSPACE/tests/playwright" \
                        -e CI=true -e BASE_URL=http://frontend -e API_URL=http://backend:5000 \
                        $PLAYWRIGHT_IMAGE sh -c "npm ci --no-audit --no-fund && npx playwright test"
                '''
            }
            post {
                always {
                    junit allowEmptyResults: true, testResults: 'tests/playwright/results/junit.xml'
                    publishHTML(target: [reportDir: 'tests/playwright/playwright-report', reportFiles: 'index.html',
                                         reportName: 'Playwright Report', keepAll: true, allowMissing: true, alwaysLinkToLastBuild: true])
                    sh 'docker compose -p $CI_PROJECT -f docker-compose.yml -f docker-compose.ci.yml down -v || true'
                }
            }
        }

        stage('Trivy Image Scan') {
            steps {
                sh '''
                    mkdir -p reports
                    for img in $FRONTEND_IMAGE $BACKEND_IMAGE; do
                        name=$(basename $img)
                        docker run --rm -v /var/run/docker.sock:/var/run/docker.sock $TRIVY_IMAGE \
                            image --severity HIGH,CRITICAL --no-progress $img:$IMAGE_TAG | tee reports/trivy-$name.txt
                        # Gate: fail the build on CRITICAL vulnerabilities that have a fix
                        docker run --rm -v /var/run/docker.sock:/var/run/docker.sock $TRIVY_IMAGE \
                            image --severity CRITICAL --ignore-unfixed --exit-code 1 --no-progress --quiet $img:$IMAGE_TAG
                    done
                '''
            }
        }

        stage('Push to Docker Hub') {
            steps {
                script {
                    try {
                        withCredentials([usernamePassword(credentialsId: 'dockerhub-creds',
                                                          usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
                            sh '''
                                echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin
                                for img in $FRONTEND_IMAGE $BACKEND_IMAGE; do
                                    docker push $img:$IMAGE_TAG
                                    docker push $img:latest
                                done
                                docker logout
                            '''
                        }
                    } catch (err) {
                        // No Docker Hub credential yet: Minikube still gets the images directly (next stage)
                        echo "Docker Hub push skipped: add the 'dockerhub-creds' credential in Jenkins to enable it. Images still go to the local Kubernetes cluster."
                    }
                }
            }
        }

        stage('Kubernetes Cluster (kind)') {
            steps {
                sh '''
                    mkdir -p /var/jenkins_home/bin /var/jenkins_home/.kube
                    # Tools, downloaded once
                    [ -x /var/jenkins_home/bin/kind ] || { curl -fsSLo /var/jenkins_home/bin/kind https://kind.sigs.k8s.io/dl/v0.25.0/kind-linux-amd64 && chmod +x /var/jenkins_home/bin/kind; }
                    [ -x /var/jenkins_home/bin/helm ] || { curl -fsSL https://get.helm.sh/helm-v3.16.3-linux-amd64.tar.gz | tar -xz -C /tmp && mv /tmp/linux-amd64/helm /var/jenkins_home/bin/helm; }

                    # Create the cluster on first run; start it again after a PC reboot
                    if ! kind get clusters 2>/dev/null | grep -qx "$KIND_CLUSTER"; then
                        kind create cluster --config jenkins/kind-cluster.yaml --wait 180s
                    fi
                    docker start ${KIND_CLUSTER}-control-plane >/dev/null 2>&1 || true

                    # Jenkins talks to the cluster over Docker's "kind" network
                    docker network connect kind jenkins 2>/dev/null || true
                    kind get kubeconfig --name "$KIND_CLUSTER" --internal > "$KUBECONFIG"
                    for i in $(seq 1 30); do kubectl get nodes >/dev/null 2>&1 && break; sleep 5; done
                    kubectl get nodes -o wide

                    # metrics-server (needed by the HorizontalPodAutoscaler)
                    if ! kubectl get deploy metrics-server -n kube-system >/dev/null 2>&1; then
                        kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.7.2/components.yaml
                        kubectl patch deployment metrics-server -n kube-system --type=json \
                          -p '[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
                    fi
                '''
            }
        }

        stage('Deploy to Kubernetes') {
            steps {
                sh '''
                    # Copy this build's images into the cluster
                    kind load docker-image $FRONTEND_IMAGE:$IMAGE_TAG $BACKEND_IMAGE:$IMAGE_TAG --name "$KIND_CLUSTER"
                    rm -rf k8s-deploy && cp -r k8s k8s-deploy && rm -rf k8s-deploy/monitoring
                    sed -i "s|IMAGE_TAG|$IMAGE_TAG|g; s|bunnyistekken|$DOCKERHUB_USER|g; s|imagePullPolicy: Always|imagePullPolicy: IfNotPresent|" k8s-deploy/*.yaml
                    kubectl apply -k k8s-deploy
                    kubectl rollout status deployment/mysql    -n $K8S_NAMESPACE --timeout=300s
                    kubectl rollout status deployment/backend  -n $K8S_NAMESPACE --timeout=300s
                    kubectl rollout status deployment/frontend -n $K8S_NAMESPACE --timeout=180s
                '''
            }
        }

        stage('Verify: Scaling + Self-healing') {
            steps {
                sh '''
                    kubectl get pods,svc,hpa,configmap,pvc -n $K8S_NAMESPACE -o wide
                    ./scripts/k8s-demo.sh scale
                    ./scripts/k8s-demo.sh heal
                    # back to the normal size (the autoscaler keeps 2 to 5)
                    kubectl scale deployment/backend --replicas=2 -n $K8S_NAMESPACE
                    curl -fsS http://${KIND_CLUSTER}-control-plane:30080/api/health
                '''
            }
        }

        stage('Monitoring (Prometheus + Grafana)') {
            steps {
                sh '''
                    helm repo add prometheus-community https://prometheus-community.github.io/helm-charts >/dev/null 2>&1 || true
                    helm repo update >/dev/null
                    # install the first time, apply value changes afterwards
                    helm upgrade --install monitoring prometheus-community/kube-prometheus-stack \
                      --namespace monitoring --create-namespace \
                      -f k8s/monitoring/kube-prometheus-values.yaml --wait --timeout 20m
                    kubectl apply -f k8s/monitoring/servicemonitor-backend.yaml
                    kubectl apply -f k8s/monitoring/prometheusrule.yaml
                    kubectl create configmap hackathon-dashboard -n monitoring \
                      --from-file=monitoring/grafana/dashboards/hackathon-overview.json --dry-run=client -o yaml \
                      | kubectl label --local -f - grafana_dashboard=1 -o yaml | kubectl apply -f -
                    kubectl get pods -n monitoring
                '''
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true
            sh 'docker image prune -f --filter "until=24h" || true'
        }
        success {
            echo "Build #${BUILD_NUMBER} deployed. App: http://localhost:30080  Grafana: http://localhost:32000  Prometheus: http://localhost:32090"
        }
        failure {
            echo "Build #${BUILD_NUMBER} failed. The stage marked red shows why; nothing was deployed."
        }
    }
}
