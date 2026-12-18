#!/usr/bin/env bash
# Creates jenkins/.env with a random Jenkins admin password (git-ignored).
cd "$(dirname "$0")"
[ -f .env ] || printf 'JENKINS_ADMIN_PASSWORD=%s\n' "$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20)" > .env
echo "jenkins/.env is ready (open it if you want to log in as admin)."
