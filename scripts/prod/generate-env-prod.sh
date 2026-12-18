#!/usr/bin/env bash
# Generate strong production secrets into .env.prod on the AWS server itself.
# NEVER prints secrets to stdout or logs.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${REPO_DIR}/.env.prod"
BACKUP_KEY_DIR="/etc/jeebli"
BACKUP_KEY_FILE="${BACKUP_KEY_DIR}/backup.key"
FORCE="false"

if [[ "${1:-}" == "--force" ]]; then
  FORCE="true"
fi

if [[ -f "${ENV_FILE}" && "${FORCE}" != "true" ]]; then
  echo "[INFO] ${ENV_FILE} already exists. Refusing to overwrite (pass --force to regenerate)."
  exit 0
fi

umask 077

DJANGO_SECRET_KEY="$(openssl rand -hex 48)"
POSTGRES_PASSWORD="$(openssl rand -hex 24)"
REDIS_PASSWORD="$(openssl rand -hex 24)"
PAYMENT_WEBHOOK_SECRET="$(openssl rand -hex 32)"

cat > "${ENV_FILE}" <<EOF
# =============================================================================
# JEEBLI | جيبلي — Production Environment (.env.prod)
# Generated on server. Permissions: 0600. NEVER commit or print this file.
# =============================================================================
APP_ENV=production
DJANGO_DEBUG=False
DJANGO_SECRET_KEY=${DJANGO_SECRET_KEY}

# Phase 1 (Pre-domain): strictly loopback + server Elastic IP; Phase 2 updates to official domains
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,13.63.29.131,backend
CORS_ALLOWED_ORIGINS=http://127.0.0.1:8080,http://localhost:8080
CSRF_TRUSTED_ORIGINS=http://127.0.0.1:8080,http://localhost:8080
ADMIN_WEB_URL=http://127.0.0.1:8080

# Phase 1 Reverse Proxy (locked-down public IP; Phase 2 switches to Caddyfile.phase2)
CADDYFILE_PATH=./infra/proxy/Caddyfile.phase1
ACME_EMAIL=ops@jeebli.iq

# Phase 1 HTTPS toggle (False before domain registration so SSM loopback works; True in Phase 2)
SECURE_SSL_REDIRECT=False
SESSION_COOKIE_SECURE=False
CSRF_COOKIE_SECURE=False
SECURE_HSTS_SECONDS=31536000

# Hardened Admin & API Docs Guards
DJANGO_ADMIN_ENABLED=False
ENABLE_PROD_API_DOCS=False
ADMIN_MFA_REQUIRED=True
ENABLE_DEV_RIDER_SIMULATION=False

# Localization & Timezone
DEFAULT_LANGUAGE=ar
DEFAULT_CURRENCY=IQD
DEFAULT_TIMEZONE=Asia/Baghdad

# PostgreSQL (Docker internal network only)
USE_POSTGRES=True
DB_ENGINE=postgresql
POSTGRES_DB=jeebli_prod
POSTGRES_USER=jeebli_user
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
DB_SSL_MODE=disable
DATABASE_URL=postgresql://jeebli_user:${POSTGRES_PASSWORD}@postgres:5432/jeebli_prod
DB_CONN_MAX_AGE=60
DB_DISABLE_SERVER_SIDE_CURSORS=True

# Redis & Celery (Docker internal network only)
REDIS_PASSWORD=${REDIS_PASSWORD}
REDIS_URL=redis://:${REDIS_PASSWORD}@redis:6379/0
CELERY_BROKER_URL=redis://:${REDIS_PASSWORD}@redis:6379/1
CELERY_RESULT_BACKEND=redis://:${REDIS_PASSWORD}@redis:6379/2
DISPATCH_WATCHDOG_INTERVAL_SECONDS=60

# JWT & OTP
JWT_ACCESS_MINUTES=30
JWT_REFRESH_DAYS=14
OTP_EXPIRY_SECONDS=300
OTP_MAX_ATTEMPTS=5

# Closed-Pilot Scope: External Push / Online Payments / SMS remain OFF
FCM_PROJECT_ID=
FCM_SERVICE_ACCOUNT_JSON=
FCM_SERVER_KEY=
SMS_OTP_PROVIDER=console
SMS_OTP_API_KEY=
MAPS_PROVIDER=mock
MAPS_API_KEY=
PAYMENT_GATEWAY_PROVIDER=disabled
PAYMENT_GATEWAY_API_KEY=
PAYMENT_GATEWAY_VERIFY_URL=
PAYMENT_WEBHOOK_SECRET=${PAYMENT_WEBHOOK_SECRET}
SUPABASE_REALTIME_ENABLED=False

# Structured privacy-redacting JSON logs
LOG_LEVEL=INFO
EOF

chmod 600 "${ENV_FILE}"

# Create dedicated AES-256 backup encryption key (root-only 0600)
if [[ ! -f "${BACKUP_KEY_FILE}" ]]; then
  sudo mkdir -p "${BACKUP_KEY_DIR}"
  sudo chmod 700 "${BACKUP_KEY_DIR}"
  openssl rand -base64 48 | sudo tee "${BACKUP_KEY_FILE}" >/dev/null
  sudo chmod 600 "${BACKUP_KEY_FILE}"
  echo "[OK] Created encrypted backup key at ${BACKUP_KEY_FILE} (0600)."
fi

echo "[OK] Generated ${ENV_FILE} with permissions 0600. No secrets were printed."
