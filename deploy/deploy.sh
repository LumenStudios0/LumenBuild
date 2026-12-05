#!/usr/bin/env bash
# Run on the VPS: bash /opt/lumenbuild/deploy/deploy.sh
# Pulls the latest main, rebuilds only the app container, and syncs the database schema.
# Stops if the checkout has local changes, so a deploy never ships something that is not in git.
set -euo pipefail
cd /opt/lumenbuild

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Local changes in /opt/lumenbuild. Commit or discard them, then run this again." >&2
  exit 1
fi

git fetch origin main
git checkout main
git pull --ff-only origin main
echo "Deploying $(git log --oneline -1)"

docker compose -f deploy/docker-compose.yml up -d --build app
docker compose -f deploy/docker-compose.yml exec -T app npx prisma db push
echo "Deploy finished."
