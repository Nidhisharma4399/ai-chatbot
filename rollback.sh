#!/usr/bin/env bash
# Instantly flips traffic back to the previously active color.
set -e
cd "$(dirname "$0")"

ACTIVE_FILE="lb/active_upstream.conf"
if grep -q "blue" "$ACTIVE_FILE"; then
  TARGET="green"
else
  TARGET="blue"
fi

if ! docker ps --format '{{.Names}}' | grep -q "aichat_frontend_${TARGET}"; then
  echo "!! aichat_frontend_${TARGET} is not running, cannot roll back to it."
  exit 1
fi

echo ">> Rolling back to $TARGET..."
echo "server aichat_frontend_${TARGET}:80;" > "$ACTIVE_FILE"
docker exec aichat_lb nginx -s reload
echo ">> Traffic is back on $TARGET."
