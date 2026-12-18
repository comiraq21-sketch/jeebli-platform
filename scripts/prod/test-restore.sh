#!/usr/bin/env bash
# JEEBLI | جيبلي — Real Encrypted Backup Restore Verification
# Decrypts latest DB backup into a clean temporary PostgreSQL database, verifies tables & pilot flags,
# measures exact restore duration, verifies media archive decryption, then cleans up temporary artifacts.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${REPO_DIR}/docker-compose.prod.yml"
ENV_FILE="${REPO_DIR}/.env.prod"
BACKUP_ROOT="/var/backups/jeebli"
KEY_FILE="/etc/jeebli/backup.key"

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

LATEST_DB="$(ls -1t "${BACKUP_ROOT}/db"/jeebli_db_*.dump.enc 2>/dev/null | head -n1 || true)"
LATEST_MEDIA="$(ls -1t "${BACKUP_ROOT}/media"/jeebli_media_*.tar.gz.enc 2>/dev/null | head -n1 || true)"

if [[ -z "${LATEST_DB}" ]]; then
  echo "[ERROR] No encrypted DB backup found in ${BACKUP_ROOT}/db"
  exit 1
fi

echo "=== [1/4] Verifying SHA-256 checksums ==="
sha256sum -c "${LATEST_DB}.sha256"
if [[ -n "${LATEST_MEDIA}" ]]; then
  sha256sum -c "${LATEST_MEDIA}.sha256"
fi

TEMP_DB="jeebli_restore_verify_$(date +%s)"
cleanup() {
  docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T postgres \
    psql -U "${POSTGRES_USER}" -d postgres -c "DROP DATABASE IF EXISTS \"${TEMP_DB}\";" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "=== [2/4] Creating clean temporary database ${TEMP_DB} and restoring encrypted dump ==="
START_TS="$(date +%s)"

docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T postgres \
  psql -U "${POSTGRES_USER}" -d postgres -c "CREATE DATABASE \"${TEMP_DB}\";" >/dev/null

openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass "file:${KEY_FILE}" -in "${LATEST_DB}" \
  | docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T postgres \
    pg_restore -U "${POSTGRES_USER}" -d "${TEMP_DB}" --no-owner --no-privileges --exit-on-error

END_TS="$(date +%s)"
ELAPSED="$((END_TS - START_TS))"

echo "=== [3/4] Validating restored schema & data ==="
TABLE_COUNT="$(docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T postgres \
  psql -U "${POSTGRES_USER}" -d "${TEMP_DB}" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")"
MIGRATIONS_COUNT="$(docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T postgres \
  psql -U "${POSTGRES_USER}" -d "${TEMP_DB}" -tAc "SELECT count(*) FROM django_migrations;")"
PILOT_ROW="$(docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T postgres \
  psql -U "${POSTGRES_USER}" -d "${TEMP_DB}" -tAc "SELECT count(*) FROM support_system_settings WHERE key='pilot_scope_flags';")"

if [[ "${TABLE_COUNT}" -lt 10 || "${MIGRATIONS_COUNT}" -lt 1 || "${PILOT_ROW}" -lt 1 ]]; then
  echo "[ERROR] Restore verification failed (tables=${TABLE_COUNT}, migrations=${MIGRATIONS_COUNT}, pilot_row=${PILOT_ROW})."
  exit 1
fi

echo "[OK] DB restore verified: tables=${TABLE_COUNT}, migrations=${MIGRATIONS_COUNT}, pilot_scope_flags=${PILOT_ROW}, duration=${ELAPSED}s."

if [[ -n "${LATEST_MEDIA}" ]]; then
  echo "=== [4/4] Verifying encrypted media archive decryption & tar integrity ==="
  MEDIA_COUNT="$(openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass "file:${KEY_FILE}" -in "${LATEST_MEDIA}" | tar tzf - | wc -l)"
  echo "[OK] Media archive verified: ${LATEST_MEDIA} (entries=${MEDIA_COUNT})."
fi

echo "=== RESTORE TEST PASSED ==="
echo "Backup location : ${BACKUP_ROOT}"
echo "Latest DB dump  : ${LATEST_DB}"
echo "Latest Media    : ${LATEST_MEDIA:-none}"
echo "Restore time    : ${ELAPSED} seconds"
