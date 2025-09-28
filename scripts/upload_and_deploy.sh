#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE:-http://localhost:3000}"

if [ $# -lt 2 ]; then
  echo "Usage: $0 <model.gguf> <alias>"
  exit 1
fi

FILE="$1"; ALIAS="$2"
[ -f "$FILE" ] || { echo "File not found: $FILE"; exit 1; }

echo "==> INIT"
INIT=$(curl -s -X POST "$BASE/api/blob/multipart/init" \
  -H 'Content-Type: application/json' \
  --data "{\"filename\":\"$(basename "$FILE")\"}")
echo "$INIT" | jq .

upload_id=$(echo "$INIT" | jq -r '.upload_id // .uploadId // .UploadId // .id')
key=$(echo "$INIT" | jq -r '.key // .object_key // .Key')
part_size=$(echo "$INIT" | jq -r '.part_size // .partSize // 5242880')
[ "$upload_id" != "null" ] && [ "$key" != "null" ] || { echo "Bad init response"; exit 1; }

size=$(wc -c < "$FILE")
pn=1
parts_json=""
sep=""
off=0

echo "==> UPLOAD: size=$size part_size=$part_size"
while [ $off -lt $size ]; do
  echo "  - part $pn"
  SIGN=$(curl -s -X POST "$BASE/api/blob/multipart/sign" \
    -H 'Content-Type: application/json' \
    --data "{\"key\":\"$key\",\"upload_id\":\"$upload_id\",\"uploadId\":\"$upload_id\",\"part_number\":$pn,\"partNumber\":$pn}")
  url=$(echo "$SIGN" | jq -r '.signed_url // .signedUrl // .url // .presigned_url')
  [ "$url" != "null" ] || { echo "sign failed: $SIGN"; exit 1; }

  etag=$(
    dd if="$FILE" bs=$part_size skip=$((pn-1)) count=1 status=none \
    | curl -sS -X PUT "$url" --data-binary @- -H 'Content-Type: application/octet-stream' -D - \
    | tr -d '\r' | awk '/^ETag:/ {gsub(/"/,"",$2); print $2}'
  )
  [ -n "$etag" ] || etag="$pn"
  parts_json="${parts_json}${sep}{\"partNumber\":$pn,\"etag\":\"$etag\"}"
  sep=","
  off=$((off + part_size))
  pn=$((pn + 1))
done

echo "==> COMPLETE"
COMP=$(curl -s -X POST "$BASE/api/blob/multipart/complete" \
  -H 'Content-Type: application/json' \
  --data "{\"key\":\"$key\",\"upload_id\":\"$upload_id\",\"uploadId\":\"$upload_id\",\"parts\":[${parts_json}],\"Parts\":[${parts_json//partNumber/PartNumber//etag/ETag}]}")

echo "$COMP" | jq .
model_id=$(echo "$COMP" | jq -r '.model_id // .modelId // .id')
[ "$model_id" != "null" ] || { echo "no model_id from complete"; exit 1; }

echo "==> FETCH DEVICES"
DEVS=$(curl -s "$BASE/api/admin/status" | jq -c '[.workers[].device_id] // []')
if [ "$(echo "$DEVS" | jq 'length')" -eq 0 ]; then
  DEVS='["pixel_7a_001","galaxy_s22_001","huawei_p50_001"]'
fi
echo "devices: $DEVS"

echo "==> DEPLOY"
DEP=$(curl -s -X POST "$BASE/api/deployments/create" \
  -H 'Content-Type: application/json' \
  --data "{\"model_id\":\"$model_id\",\"alias\":\"$ALIAS\",\"default_devices\":$DEVS}")
echo "$DEP" | jq .

echo "Done. Alias: $ALIAS"
