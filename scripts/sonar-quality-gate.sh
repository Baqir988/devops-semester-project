#!/usr/bin/env bash
# Creates the "Hackathon DevOps" quality gate and makes it the default, so every
# analysis (Jenkins and GitHub Actions) is judged by the same rules:
#   - fail on any high/critical or blocker bug or vulnerability (rating worse than C)
#   - fail when more than 3% of the code is duplicated
# The built-in "Sonar way" gate also asks for 80% unit-test coverage; this project is
# tested end to end with Playwright, Selenium and Pylenium instead, so coverage is not a condition.
#
# Usage: SONAR_HOST_URL=http://sonarqube:9000 SONAR_ADMIN_AUTH=admin:<password> ./scripts/sonar-quality-gate.sh
set -euo pipefail
HOST="${SONAR_HOST_URL:?set SONAR_HOST_URL}"
AUTH="${SONAR_ADMIN_AUTH:?set SONAR_ADMIN_AUTH}"
GATE="Hackathon DevOps"

post() { curl -s -o /dev/null -w '%{http_code}' -u "$AUTH" -X POST "$HOST/api/$1" "${@:2}"; }

if ! curl -fsS -u "$AUTH" -G "$HOST/api/qualitygates/show" --data-urlencode "name=$GATE" > /dev/null 2>&1; then
  post qualitygates/create --data-urlencode "name=$GATE" > /dev/null
  echo "Created quality gate: $GATE"
fi

# Ratings: 1=A ... 5=E. "GT 3" fails on D (high/critical) and E (blocker).
# SonarQube 10.8+ (MQR mode) names the ratings software_quality_*; older versions use the classic names.
add_condition() {   # add_condition <metric> <threshold> [<fallback metric>]
  local code
  code=$(post qualitygates/create_condition --data-urlencode "gateName=$GATE" -d "metric=$1" -d op=GT -d "error=$2")
  if [ "$code" != "200" ] && [ -n "${3:-}" ]; then
    post qualitygates/create_condition --data-urlencode "gateName=$GATE" -d "metric=$3" -d op=GT -d "error=$2" > /dev/null
  fi
}
EXISTING=$(curl -fsS -u "$AUTH" -G "$HOST/api/qualitygates/show" --data-urlencode "name=$GATE" | jq -r '[.conditions[].metric] | join(" ")')
for pair in "software_quality_reliability_rating reliability_rating" "software_quality_security_rating security_rating" \
            "new_software_quality_reliability_rating new_reliability_rating" "new_software_quality_security_rating new_security_rating"; do
  set -- $pair
  case " $EXISTING " in *" $1 "*|*" $2 "*) ;; *) add_condition "$1" 3 "$2" ;; esac
done
case " $EXISTING " in *" new_duplicated_lines_density "*) ;; *) add_condition new_duplicated_lines_density 3 ;; esac

# SonarQube copies its default "Clean as you code" rules into a new gate; remove the ones
# this project does not use (unit-test coverage, zero new issues of any size, hotspot review)
curl -fsS -u "$AUTH" -G "$HOST/api/qualitygates/show" --data-urlencode "name=$GATE" \
  | jq -r '.conditions[] | select(.metric == "new_coverage" or .metric == "new_violations" or .metric == "new_security_hotspots_reviewed") | .id' \
  | while read -r id; do post qualitygates/delete_condition -d "id=$id" > /dev/null; done

post qualitygates/set_as_default --data-urlencode "name=$GATE" > /dev/null
echo "Quality gate \"$GATE\" is the default:"
curl -fsS -u "$AUTH" -G "$HOST/api/qualitygates/show" --data-urlencode "name=$GATE" \
  | jq -r '.conditions[] | "  fail if \(.metric) \(.op) \(.error)"'
