#!/usr/bin/env bash
# Build on this machine for the server's CPU, ship the image over SSH, restart.
# The server never compiles anything.
#
#   DEPLOY_HOST=user@host DEPLOY_PORT=22 DEPLOY_DIR=/srv/aorta ./deploy.sh
#   (or put those in .deploy.env)
set -euo pipefail
cd "$(dirname "$0")"
[ -f .deploy.env ] && . ./.deploy.env
: "${DEPLOY_HOST:?set DEPLOY_HOST (user@host)}" "${DEPLOY_DIR:?set DEPLOY_DIR}"
PORT="${DEPLOY_PORT:-22}"
PLATFORM="${DEPLOY_PLATFORM:-linux/amd64}"
DOCKER="${DEPLOY_DOCKER:-docker}"
ssh_() { ssh -p "$PORT" "$DEPLOY_HOST" "$@"; }

t0=$(date +%s)
echo "▸ build ($PLATFORM)"
docker buildx build --platform "$PLATFORM" -t aorta:latest --load .
echo "▸ ship image"
docker save aorta:latest | gzip -1 | ssh_ "$DOCKER load"
echo "▸ sync sources (fallback builds on the server)"
COPYFILE_DISABLE=1 tar --exclude=./target --exclude=./data --exclude=./.env --exclude=./.deploy.env \
  --exclude=./compose.yaml --exclude=./.git --exclude='._*' -czf - . | ssh_ "cd '$DEPLOY_DIR' && tar -xzf - 2>/dev/null || true"
echo "▸ restart"
ssh_ "cd '$DEPLOY_DIR' && $DOCKER compose -p aorta up -d --no-build aorta"
echo "✓ deployed in $(( $(date +%s) - t0 ))s"
