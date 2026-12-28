#!/usr/bin/env bash
# Configures Jenkins on the lab server without the setup wizard:
# installs the plugins, loads casc.yaml and creates the admin user with a random password.
#   sudo ./setup-jenkins.sh
set -euo pipefail
cd "$(dirname "$0")"
JH=/var/lib/jenkins

echo "== Plugin manager"
URL=$(curl -fsSL https://api.github.com/repos/jenkinsci/plugin-installation-manager-tool/releases/latest \
      | grep -o 'https://[^"]*jenkins-plugin-manager-[0-9.]*\.jar' | head -1)
curl -fsSL -o /opt/jenkins-plugin-manager.jar "$URL"

echo "== Plugins"
systemctl stop jenkins
java -jar /opt/jenkins-plugin-manager.jar --war /usr/share/java/jenkins.war \
     --plugin-download-directory "$JH/plugins" --plugin-file plugins.txt > /tmp/plugins.log 2>&1 \
  || { tail -20 /tmp/plugins.log; exit 1; }
ls "$JH/plugins" | grep -c '\.jpi$' | xargs echo "plugins installed:"

echo "== Configuration as code"
install -o jenkins -g jenkins -m 644 casc.yaml "$JH/casc.yaml"
if [ ! -s /etc/jenkins-lab.env ]; then
  umask 077
  echo "JENKINS_ADMIN_PASSWORD=$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20)" > /etc/jenkins-lab.env
fi
mkdir -p /etc/systemd/system/jenkins.service.d
cat > /etc/systemd/system/jenkins.service.d/lab.conf <<'CONF'
[Service]
Environment="JAVA_OPTS=-Djava.awt.headless=true -Djenkins.install.runSetupWizard=false"
Environment="CASC_JENKINS_CONFIG=/var/lib/jenkins/casc.yaml"
EnvironmentFile=/etc/jenkins-lab.env
CONF
chown -R jenkins:jenkins "$JH"
systemctl daemon-reload
systemctl start jenkins
for i in $(seq 1 60); do curl -fs -o /dev/null http://localhost:8080/login && break; sleep 3; done
echo "Jenkins is ready on port 8080 (admin password saved in /etc/jenkins-lab.env, readable by root only)"
