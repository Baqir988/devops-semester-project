#!/usr/bin/env bash
# Fails the build when SonarQube found CRITICAL/BLOCKER bugs or vulnerabilities.
# Usage: SONAR_HOST_URL=... SONAR_TOKEN=... ./scripts/sonar-quality-check.sh <projectKey>
set -euo pipefail
KEY="${1:-hackathon-devops}"
HOST="${SONAR_HOST_URL:?set SONAR_HOST_URL}"
AUTH="${SONAR_TOKEN:?set SONAR_TOKEN}:"
OUT="${REPORT_DIR:-reports}"
mkdir -p "$OUT"

api() { curl -fsS -u "$AUTH" "$HOST/api/$1"; }

# Full issue list + quality gate for the report
api "issues/search?projects=$KEY&resolved=false&ps=500" > "$OUT/sonar-issues.json"
api "qualitygates/project_status?projectKey=$KEY" > "$OUT/sonar-quality-gate.json"
api "measures/component?component=$KEY&metricKeys=bugs,vulnerabilities,code_smells,security_hotspots,ncloc,duplicated_lines_density" > "$OUT/sonar-measures.json"

# Critical issues (new "impact" API first, classic severities as fallback)
if CRIT=$(api "issues/search?projects=$KEY&resolved=false&impactSeverities=BLOCKER,HIGH&impactSoftwareQualities=SECURITY,RELIABILITY&ps=100" 2>/dev/null); then :; else
  CRIT=$(api "issues/search?projects=$KEY&resolved=false&severities=BLOCKER,CRITICAL&types=BUG,VULNERABILITY&ps=100")
fi
COUNT=$(echo "$CRIT" | jq '.total')
GATE=$(jq -r '.projectStatus.status' "$OUT/sonar-quality-gate.json")

echo "SonarQube quality gate: $GATE"
jq -r '.component.measures[] | "  \(.metric): \(.value)"' "$OUT/sonar-measures.json"
echo "Critical bugs/vulnerabilities: $COUNT"

if [ "$COUNT" -gt 0 ]; then
  echo "$CRIT" | jq -r '.issues[] | "  ✗ [\(.severity // "HIGH")] \(.component | split(":")[1]):\(.line // "-")  \(.message)"'
  echo "FAILED: fix the critical issues above." >&2
  exit 1
fi
if [ "$GATE" = "ERROR" ]; then
  echo "FAILED: quality gate is red." >&2
  exit 1
fi
echo "PASSED: no critical issues."
