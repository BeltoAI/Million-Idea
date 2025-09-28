#!/usr/bin/env bash
set -euo pipefail
API_BASE="${API_BASE:-http://localhost:3000}"
FILE="${1:-}"
if [[ -z "$FILE" || ! -f "$FILE" ]]; then
  echo "usage: API_BASE=http://localhost:3000 scripts/multipart_upload.sh /path/to/model.gguf" >&2
  exit 1
fi
FNAME="$(basename "$FILE")"
INIT_JSON=$(curl -s -X POST "$API_BASE/api/blob/multipart/init" -H 'Content-Type: application/json' -d "{\"filename\":\"$FNAME\"}")
KEY=$(echo "$INIT_JSON" | jq -r .key)
UPLOAD_ID=$(echo "$INIT_JSON" | jq -r .uploadId)
PART_SIZE=$(echo "$INIT_JSON" | jq -r .partSize)
[[ -z "$KEY" || -z "$UPLOAD_ID" || -z "$PART_SIZE" ]] && { echo "init failed: $INIT_JSON" >&2; exit 1; }

TMPDIR=$(mktemp -d)
split -b "$PART_SIZE" -d -a 5 --additional-suffix=.part "$FILE" "$TMPDIR/part_"
PARTS_JSON="[]"
PN=1
for P in "$TMPDIR"/part_*.part; do
  [[ -e "$P" ]] || { echo "no parts created"; exit 1; }
  SIGN=$(curl -s -X POST "$API_BASE/api/blob/multipart/sign" -H 'Content-Type: application/json' -d "{\"key\":\"$KEY\",\"uploadId\":\"$UPLOAD_ID\",\"partNumber\":$PN}")
  URL=$(echo "$SIGN" | jq -r .url)
  [[ -z "$URL" || "$URL" == "null" ]] && { echo "sign failed for part $PN: $SIGN" >&2; exit 1; }
  HDRS=$(mktemp)
  curl -s -X PUT -T "$P" -D "$HDRS" -o /dev/null "$URL"
  ETAG=$(grep -i '^etag:' "$HDRS" | awk -F': ' '{print $2}' | tr -d '\r')
  [[ -z "$ETAG" ]] && { echo "missing ETag for part $PN" >&2; exit 1; }
  PARTS_JSON=$(echo "$PARTS_JSON" | jq --arg et "$ETAG" --argjson pn $PN '. + [{"partNumber":$pn,"etag":$et}]')
  rm -f "$HDRS"
  echo "uploaded part $PN"
  PN=$((PN+1))
done
COMP=$(curl -s -X POST "$API_BASE/api/blob/multipart/complete" -H 'Content-Type: application/json' -d "{\"key\":\"$KEY\",\"uploadId\":\"$UPLOAD_ID\",\"parts\":$PARTS_JSON,\"model_name\":\"$FNAME\"}")
echo "$COMP"
rm -rf "$TMPDIR"
