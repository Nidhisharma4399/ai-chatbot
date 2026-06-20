#!/usr/bin/env bash
# Zero-downtime blue-green deploy for aichat.
# Usage: ./deploy.sh   (after pulling new code into ./app)
set -e

cd "$(dirname "$0")"

ACTIVE_FILE="lb/active_upstream.conf"
if grep -q "blue" "$ACTIVE_FILE"; then
  CURRENT="blue"
  TARGET="green"
else
  CURRENT="green"
  TARGET="blue"
fi

echo ">> Currently active: $CURRENT"
echo ">> Deploying new version to: $TARGET"

# Ensure networks exist (idempotent)
docker network create aichat_blue_net 2>/dev/null || true
docker network create aichat_green_net 2>/dev/null || true

# Build & start the idle color with the new code
docker compose -f docker-compose.${TARGET}.yml up -d --build

# Health check loop (max 60s)
TARGET_PORT=$([ "$TARGET" = "blue" ] && echo 8099 || echo 8100)
echo ">> Waiting for $TARGET backend to become healthy on port $TARGET_PORT..."
for i in $(seq 1 30); do
  if curl -fs "http://127.0.0.1:${TARGET_PORT}/health" > /dev/null; then
    echo ">> $TARGET backend is healthy."
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "!! $TARGET backend failed health check. Aborting, $CURRENT stays live."
    docker compose -f docker-compose.${TARGET}.yml logs --tail 50
    exit 1
  fi
  sleep 2
done

# Also sanity check the frontend responds
TARGET_FE_PORT=$([ "$TARGET" = "blue" ] && echo 3099 || echo 3100)
if ! curl -fs "http://127.0.0.1:${TARGET_FE_PORT}/" > /dev/null; then
  echo "!! $TARGET frontend not responding. Aborting, $CURRENT stays live."
  exit 1
fi

# Flip the load balancer to the new color (this is the zero-downtime switch)
echo ">> Switching live traffic to $TARGET..."
echo "server aichat_frontend_${TARGET}:80;" > "$ACTIVE_FILE"
docker exec aichat_lb nginx -s reload

echo ">> Live traffic is now on $TARGET."
echo ">> Old version ($CURRENT) is still running for instant rollback."
echo ">> Run ./rollback.sh to revert, or ./cleanup.sh to stop $CURRENT once you're confident."
