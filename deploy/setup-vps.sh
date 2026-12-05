#!/usr/bin/env bash
# Run ON THE VPS as root, once. Installs Docker and prepares the app folder.
set -euo pipefail

apt-get update
apt-get install -y ca-certificates curl git ufw
curl -fsSL https://get.docker.com | sh

# Firewall: SSH, HTTP, HTTPS only
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# Nightly Postgres backup (keeps 7 days)
mkdir -p /opt/lumenbuild/backups
cat > /etc/cron.d/lumenbuild-backup <<'EOF'
0 3 * * * root docker compose -f /opt/lumenbuild/deploy/docker-compose.yml exec -T db pg_dump -U lumen lumenbuild | gzip > /opt/lumenbuild/backups/db-$(date +\%F).sql.gz && find /opt/lumenbuild/backups -name 'db-*.sql.gz' -mtime +7 -delete
EOF

echo "Docker, firewall and backup cron are set up."
echo "Next: clone the repo into /opt/lumenbuild, copy deploy/.env.example to deploy/.env, fill it in, then run: docker compose -f deploy/docker-compose.yml up -d --build"
