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
    }

    options {
        buildDiscarder(logRotator(numToKeepStr: '15'))
        timeout(time: 45, unit: 'MINUTES')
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
                    docker build -t $BACKEND_IMAGE:$IMAGE_TAG  -t $BACKEND_IMAGE:latest  ./backend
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
                        unstable("Docker Hub push skipped: add the 'dockerhub-creds' credential in Jenkins to enable it")
                    }
                }
            }
        }

        stage('Deploy to Kubernetes') {
            steps {
                sh '''
                    kubectl cluster-info
                    # Minikube has its own image store: copy the new images in.
                    # Docker Desktop Kubernetes shares Docker's images, so nothing to copy.
                    if docker ps --format '{{.Names}}' | grep -qx minikube; then
                        for img in $FRONTEND_IMAGE $BACKEND_IMAGE; do
                            docker save $img:$IMAGE_TAG | docker exec -i minikube docker load
                        done
                    fi
                    rm -rf k8s-deploy && cp -r k8s k8s-deploy
                    sed -i "s|IMAGE_TAG|$IMAGE_TAG|g; s|bunnyistekken|$DOCKERHUB_USER|g; s|imagePullPolicy: Always|imagePullPolicy: IfNotPresent|" k8s-deploy/*.yaml
                    kubectl apply -k k8s-deploy
                '''
            }
        }

        stage('Verify') {
            steps {
                sh '''
                    kubectl rollout status deployment/mysql    -n $K8S_NAMESPACE --timeout=300s
                    kubectl rollout status deployment/backend  -n $K8S_NAMESPACE --timeout=300s
                    kubectl rollout status deployment/frontend -n $K8S_NAMESPACE --timeout=180s
                    kubectl get pods,svc,hpa -n $K8S_NAMESPACE -o wide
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
            echo "Build #${BUILD_NUMBER} deployed. Open the app with: minikube service frontend -n hackathon --url"
        }
        failure {
            echo "Build #${BUILD_NUMBER} failed. The stage marked red shows why; nothing was deployed."
        }
    }
}
