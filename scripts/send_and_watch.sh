#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE:-http://localhost:3000}"

if [ $# -lt 2 ]; then
  echo "Usage: $0 <alias> <prompt...>"
  exit 1
fi
ALIAS="$1"; shift
PROMPT="$*"

JOB=$(curl -s -X POST "$BASE/api/infer/$ALIAS" \
  -H 'Content-Type: application/json' \
  --data "{\"prompt\":\"$PROMPT\",\"max_tokens\":128}" \
  | jq -r '.job_id // .id // .job.id // empty')

if [ -z "$JOB" ]; then
  echo "Failed to start job (alias exists?):"
  curl -s -X POST "$BASE/api/infer/$ALIAS" -H 'Content-Type: application/json' --data "{\"prompt\":\"$PROMPT\",\"max_tokens\":128}"
  exit 1
fi

echo "JOB=$JOB"
for i in $(seq 1 200); do
  curl -s -X POST "$BASE/api/dev/step" >/dev/null || true
  OUT=$(curl -s "$BASE/api/jobs/$JOB")
  STATUS=$(echo "$OUT" | jq -r '.job.status // "unknown"')
  TEXT=$(echo "$OUT" | jq -r '.job.result_text // ""')
  echo "$STATUS | ${TEXT:0:200}"
  [ "$STATUS" = "done" ] && break
  sleep 0.4
done

echo
echo "=== RESULT ==="
curl -s "$BASE/api/jobs/$JOB" | jq -r '.job.result_text // ""'
