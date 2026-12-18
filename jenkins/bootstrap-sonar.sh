#!/usr/bin/env bash
# One-time SonarQube setup, run inside the Jenkins container:
#   docker exec jenkins bootstrap-sonar.sh
# Generates a new SonarQube admin password and an analysis token and keeps both
# in /var/jenkins_home/secrets/ (never printed, never committed).
set -euo pipefail
SONAR=http://sonarqube:9000
SECRETS=/var/jenkins_home/secrets
mkdir -p "$SECRETS"

echo "Waiting for SonarQube..."
until [ "$(curl -s $SONAR/api/system/status | jq -r .status)" = "UP" ]; do sleep 5; done

if [ ! -s "$SECRETS/sonar-admin-password" ]; then
  NEWPASS="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20)Aa1!"
  curl -sf -u admin:admin -X POST "$SONAR/api/users/change_password" \
    --data-urlencode login=admin --data-urlencode previousPassword=admin --data-urlencode "password=$NEWPASS"
  umask 077; printf '%s' "$NEWPASS" > "$SECRETS/sonar-admin-password"
fi
PASS=$(cat "$SECRETS/sonar-admin-password")

# Let anyone on this PC view reports without logging in (local lab)
curl -sf -u "admin:$PASS" -X POST "$SONAR/api/settings/set" -d key=sonar.forceAuthentication -d value=false

if [ ! -s "$SECRETS/sonar-token" ]; then
  TOKEN=$(curl -sf -u "admin:$PASS" -X POST "$SONAR/api/user_tokens/generate" \
          -d name=jenkins -d type=GLOBAL_ANALYSIS_TOKEN | jq -r .token)
  umask 077; printf '%s' "$TOKEN" > "$SECRETS/sonar-token"
fi
echo "SonarQube is ready for Jenkins (token stored in $SECRETS/sonar-token)."
