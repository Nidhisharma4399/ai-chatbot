#!/usr/bin/env bash
# Stops the inactive color to free resources, once you're confident in the new deploy.
set -e
cd "$(dirname "$0")"

ACTIVE_FILE="lb/active_upstream.conf"
if grep -q "blue" "$ACTIVE_FILE"; then
  IDLE="green"
else
  IDLE="blue"
fi

echo ">> Stopping idle color: $IDLE"
docker compose -f docker-compose.${IDLE}.yml down
echo ">> Done. Only the active color is running now."
