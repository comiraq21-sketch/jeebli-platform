#!/usr/bin/env bash
# JEEBLI | جيبلي — Phase 1 Production Deployment Script (AWS jeebli-prod via Systems Manager)
# Builds and starts all services inside Docker, runs migrations, collectstatic, and enforces narrow pilot scope.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${REPO_DIR}/docker-compose.prod.yml"
ENV_FILE="${REPO_DIR}/.env.prod"

cd "${REPO_DIR}"

echo "=== [1/7] Pre-flight checks ==="
command -v docker >/dev/null 2>&1 || { echo "[ERROR] docker not found"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "[ERROR] docker compose plugin not found"; exit 1; }

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[INFO] .env.prod not found; generating strong production secrets now..."
  bash "${REPO_DIR}/scripts/prod/generate-env-prod.sh"
fi

# Guard: never deploy with DEBUG=True
if grep -Eiq '^DJANGO_DEBUG=(true|1|yes)' "${ENV_FILE}"; then
  echo "[ERROR] DJANGO_DEBUG is enabled in .env.prod! Aborting production deployment."
  exit 1
fi

echo "=== [2/7] Building production Docker images ==="
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" build --pull

echo "=== [3/7] Starting PostgreSQL & Redis (internal network only) ==="
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d postgres redis

echo "Waiting for postgres and redis healthchecks..."
for i in $(seq 1 30); do
  PG_STATUS="$(docker inspect -f '{{.State.Health.Status}}' jeebli_prod_postgres 2>/dev/null || echo starting)"
  RD_STATUS="$(docker inspect -f '{{.State.Health.Status}}' jeebli_prod_redis 2>/dev/null || echo starting)"
  if [[ "${PG_STATUS}" == "healthy" && "${RD_STATUS}" == "healthy" ]]; then
    echo "[OK] postgres and redis are healthy."
    break
  fi
  sleep 2
done

echo "=== [4/7] Running Django migrations, collectstatic, and pilot-scope enforcement ==="
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" run --rm --no-deps backend \
  python manage.py migrate --noinput

docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" run --rm --no-deps backend \
  python manage.py collectstatic --noinput

docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" run --rm --no-deps backend \
  python manage.py enforce_pilot_scope

echo "=== [5/7] Starting all production services ==="
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d --remove-orphans

echo "Waiting for backend, worker, scheduler, web, and proxy to stabilize..."
sleep 15

echo "=== [6/7] Configuring daily encrypted local backup cron (03:15 Asia/Baghdad) ==="
CRON_FILE="/etc/cron.d/jeebli-prod-backup"
sudo tee "${CRON_FILE}" >/dev/null <<EOF
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
15 3 * * * root bash ${REPO_DIR}/scripts/prod/backup-encrypted.sh >> /var/log/jeebli-backup.log 2>&1
EOF
sudo chmod 644 "${CRON_FILE}"

# Ensure logrotate covers /var/log/jeebli-backup.log
sudo tee /etc/logrotate.d/jeebli-backup >/dev/null <<EOF
/var/log/jeebli-backup.log {
    weekly
    rotate 8
    compress
    missingok
    notifempty
    copytruncate
}
EOF

echo "=== [7/7] Phase 1 deployment summary ==="
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" ps
echo "--- Memory & Swap ---"
free -m
echo "--- Disk ---"
df -h /

echo ""
echo "[OK] Phase 1 deployment complete."
echo "Next steps (run inside SSM):"
echo "  1) Create initial ADMIN_SUPER safely (no password printed):"
echo "     docker compose -f docker-compose.prod.yml --env-file .env.prod exec backend python manage.py bootstrap_prod_admin --phone +9647XXXXXXXXX --mfa-out-file /tmp/admin_mfa.txt"
echo "  2) Run encrypted backup & restore test:"
echo "     sudo bash scripts/prod/backup-encrypted.sh && sudo bash scripts/prod/test-restore.sh"
echo "  3) Run full internal verification:"
echo "     bash scripts/prod/verify-prod.sh"
