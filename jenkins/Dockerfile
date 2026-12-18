# Jenkins controller with the tools the pipeline needs (Docker CLI, Compose, kubectl, jq)
FROM jenkins/jenkins:lts-jdk21

USER root
ARG DOCKER_VERSION=27.3.1
ARG COMPOSE_VERSION=v2.30.3
ARG KUBECTL_VERSION=v1.31.3

RUN apt-get update && apt-get install -y --no-install-recommends curl jq ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && curl -fsSL https://download.docker.com/linux/static/stable/x86_64/docker-${DOCKER_VERSION}.tgz \
    | tar -xz --strip-components=1 -C /usr/local/bin docker/docker \
 && mkdir -p /usr/local/lib/docker/cli-plugins \
 && curl -fsSL -o /usr/local/lib/docker/cli-plugins/docker-compose \
    https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-x86_64 \
 && chmod +x /usr/local/lib/docker/cli-plugins/docker-compose \
 && curl -fsSL -o /usr/local/bin/kubectl https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/amd64/kubectl \
 && chmod +x /usr/local/bin/kubectl

# Plugins and configuration-as-code (no setup wizard)
COPY plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt
COPY casc.yaml /var/jenkins_home/casc.yaml
COPY bootstrap-sonar.sh /usr/local/bin/bootstrap-sonar.sh
RUN chmod +x /usr/local/bin/bootstrap-sonar.sh

ENV JAVA_OPTS="-Djenkins.install.runSetupWizard=false" \
    CASC_JENKINS_CONFIG=/var/jenkins_home/casc.yaml

# Root so the pipeline can use the host's Docker socket (local lab only)
USER root
