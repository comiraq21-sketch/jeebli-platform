#!/usr/bin/env bash
# JEEBLI | جيبلي — Encrypted Local Backup (PostgreSQL + Media Volume)
# Stores AES-256-CBC (PBKDF2) encrypted archives on the encrypted EBS gp3 volume under /var/backups/jeebli/.
# Does NOT create any AWS S3 bucket or extra AWS resources.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${REPO_DIR}/docker-compose.prod.yml"
ENV_FILE="${REPO_DIR}/.env.prod"
BACKUP_ROOT="/var/backups/jeebli"
KEY_FILE="/etc/jeebli/backup.key"
RETENTION_DAYS=14
STAMP="$(date +%Y%m%d_%H%M%S)"

if [[ ! -f "${KEY_FILE}" ]]; then
  echo "[ERROR] Backup key ${KEY_FILE} missing. Run scripts/prod/generate-env-prod.sh first."
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

umask 077
mkdir -p "${BACKUP_ROOT}/db" "${BACKUP_ROOT}/media"
chmod 700 "${BACKUP_ROOT}" "${BACKUP_ROOT}/db" "${BACKUP_ROOT}/media"

DB_OUT="${BACKUP_ROOT}/db/jeebli_db_${STAMP}.dump.enc"
MEDIA_OUT="${BACKUP_ROOT}/media/jeebli_media_${STAMP}.tar.gz.enc"

echo "[$(date -Iseconds)] Starting encrypted PostgreSQL backup..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T postgres \
  pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --format=custom --compress=6 \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt -pass "file:${KEY_FILE}" -out "${DB_OUT}"

sha256sum "${DB_OUT}" > "${DB_OUT}.sha256"
echo "[OK] DB backup written: ${DB_OUT} ($(du -h "${DB_OUT}" | awk '{print $1}'))"

echo "[$(date -Iseconds)] Starting encrypted Media volume backup..."
PROJECT_NAME="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' jeebli_prod_backend)"
MEDIA_VOLUME="${PROJECT_NAME}_jeebli_prod_media"

docker run --rm -v "${MEDIA_VOLUME}:/media:ro" alpine:3.20 tar czf - -C /media . \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt -pass "file:${KEY_FILE}" -out "${MEDIA_OUT}"

sha256sum "${MEDIA_OUT}" > "${MEDIA_OUT}.sha256"
echo "[OK] Media backup written: ${MEDIA_OUT} ($(du -h "${MEDIA_OUT}" | awk '{print $1}'))"

echo "[$(date -Iseconds)] Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_ROOT}/db" -type f -mtime +${RETENTION_DAYS} -delete
find "${BACKUP_ROOT}/media" -type f -mtime +${RETENTION_DAYS} -delete

echo "[OK] Encrypted backup completed cleanly."
