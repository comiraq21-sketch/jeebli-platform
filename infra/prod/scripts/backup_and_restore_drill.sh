#!/usr/bin/env bash
# JEEBLI Production Encrypted Off-Server Backup & Clean-Environment Restore Verification
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL must be set in server environment}"
: "${BACKUP_ENCRYPTION_PASSPHRASE:?BACKUP_ENCRYPTION_PASSPHRASE must be set in server environment}"
: "${BACKUP_REMOTE_BUCKET:?BACKUP_REMOTE_BUCKET must be set (e.g. s3://jeebli-prod-backups/postgres/)}"

TS="$(date -u +%Y%m%dT%H%M%SZ)"
WORKDIR="/tmp/jeebli_backup_${TS}"
RAW_DUMP="${WORKDIR}/jeebli_${TS}.dump"
ENC_DUMP="${RAW_DUMP}.enc"
SHA_FILE="${ENC_DUMP}.sha256"

mkdir -p "${WORKDIR}"
trap 'rm -rf "${WORKDIR}"' EXIT

START_TS=$(date +%s)
echo "[1/4] Taking PostgreSQL logical backup..."
pg_dump --format=custom --no-owner --no-acl "${DATABASE_URL}" -f "${RAW_DUMP}"

echo "[2/4] Encrypting backup with AES-256-CBC (PBKDF2)..."
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt \
  -in "${RAW_DUMP}" -out "${ENC_DUMP}" \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE
sha256sum "${ENC_DUMP}" > "${SHA_FILE}"
rm -f "${RAW_DUMP}"

echo "[3/4] Uploading encrypted archive off-server to ${BACKUP_REMOTE_BUCKET}..."
aws s3 cp "${ENC_DUMP}" "${BACKUP_REMOTE_BUCKET}" --only-show-errors
aws s3 cp "${SHA_FILE}" "${BACKUP_REMOTE_BUCKET}" --only-show-errors

if [[ "${VERIFY_RESTORE:-false}" == "true" ]]; then
  : "${RESTORE_VERIFY_DB_URL:?RESTORE_VERIFY_DB_URL must point to an isolated clean verification DB}"
  echo "[4/4] Verifying decryption + clean restore into isolated verification DB..."
  DEC_DUMP="${WORKDIR}/verified.dump"
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
    -in "${ENC_DUMP}" -out "${DEC_DUMP}" \
    -pass env:BACKUP_ENCRYPTION_PASSPHRASE
  pg_restore --clean --if-exists --no-owner --no-acl -d "${RESTORE_VERIFY_DB_URL}" "${DEC_DUMP}"
  ROW_COUNT=$(psql "${RESTORE_VERIFY_DB_URL}" -tAc "SELECT count(*) FROM accounts_user;")
  echo "RESTORE_VERIFIED: accounts_user=${ROW_COUNT}"
fi

END_TS=$(date +%s)
echo "BACKUP_COMPLETE duration_seconds=$((END_TS - START_TS)) file=$(basename "${ENC_DUMP}")"
