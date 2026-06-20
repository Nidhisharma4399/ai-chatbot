#!/usr/bin/env bash
# First-time setup: creates networks, LB, and starts blue as the initial live version.
set -e
cd "$(dirname "$0")"

docker network create aichat_blue_net 2>/dev/null || true
docker network create aichat_green_net 2>/dev/null || true

docker compose -f docker-compose.blue.yml up -d --build
docker compose -f docker-compose.lb.yml up -d

echo ">> Blue is live. Load balancer running on http://127.0.0.1:3050"
echo ">> Point your domain's nginx 'proxy_pass' at 127.0.0.1:3050 instead of 3099."
