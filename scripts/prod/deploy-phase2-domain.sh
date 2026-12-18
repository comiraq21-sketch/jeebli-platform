#!/usr/bin/env bash
# JEEBLI | جيبلي — Phase 2 Domain & HTTPS Cutover Script
# Run ONLY after DNS A-records for api.jeebli.iq, admin.jeebli.iq, and portal.jeebli.iq point to 13.63.29.131.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${REPO_DIR}/docker-compose.prod.yml"
ENV_FILE="${REPO_DIR}/.env.prod"
EXPECTED_IP="13.63.29.131"
DOMAINS=("api.jeebli.iq" "admin.jeebli.iq" "portal.jeebli.iq")

cd "${REPO_DIR}"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERROR] ${ENV_FILE} not found. Complete Phase 1 first."
  exit 1
fi

echo "=== [1/4] Verifying DNS A-records point to ${EXPECTED_IP} ==="
for d in "${DOMAINS[@]}"; do
  RESOLVED="$(getent ahostsv4 "${d}" | awk '{print $1}' | head -n1 || true)"
  if [[ "${RESOLVED}" != "${EXPECTED_IP}" ]]; then
    echo "[ERROR] DNS mismatch for ${d}: got '${RESOLVED:-UNRESOLVED}', expected '${EXPECTED_IP}'."
    echo "Aborting Phase 2 cutover until DNS propagation completes."
    exit 1
  fi
  echo "[OK] ${d} -> ${RESOLVED}"
done

echo "=== [2/4] Updating .env.prod to official HTTPS domains ==="
update_env() {
  local key="$1"
  local val="$2"
  if grep -q "^${key}=" "${ENV_FILE}"; then
    sed -i "s|^${key}=.*|${key}=${val}|" "${ENV_FILE}"
  else
    echo "${key}=${val}" >> "${ENV_FILE}"
  fi
}

update_env "DJANGO_ALLOWED_HOSTS" "api.jeebli.iq,admin.jeebli.iq,portal.jeebli.iq,localhost,127.0.0.1"
update_env "CORS_ALLOWED_ORIGINS" "https://admin.jeebli.iq,https://portal.jeebli.iq,https://app.jeebli.iq"
update_env "CSRF_TRUSTED_ORIGINS" "https://api.jeebli.iq,https://admin.jeebli.iq,https://portal.jeebli.iq"
update_env "ADMIN_WEB_URL" "https://admin.jeebli.iq"
update_env "SECURE_SSL_REDIRECT" "True"
update_env "SESSION_COOKIE_SECURE" "True"
update_env "CSRF_COOKIE_SECURE" "True"
update_env "CADDYFILE_PATH" "./infra/proxy/Caddyfile.phase2"

echo "=== [3/4] Restarting services with HTTPS Caddyfile.phase2 ==="
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d --force-recreate backend celery_worker celery_beat reverse_proxy

echo "Waiting 20s for Let's Encrypt TLS certificate provisioning..."
sleep 20

echo "=== [4/4] Verifying HTTPS, security headers, and blocked endpoints ==="
curl -fsSI https://api.jeebli.iq/health/ready/ | grep -Ei '^(HTTP/|strict-transport-security|content-security-policy|permissions-policy|x-content-type-options|x-frame-options)'

for blocked_path in "/admin/" "/api/docs/" "/api/schema/"; do
  CODE="$(curl -s -o /dev/null -w '%{http_code}' "https://api.jeebli.iq${blocked_path}")"
  if [[ "${CODE}" != "404" && "${CODE}" != "401" && "${CODE}" != "403" ]]; then
    echo "[ERROR] https://api.jeebli.iq${blocked_path} returned unexpected HTTP ${CODE}!"
    exit 1
  fi
  echo "[OK] https://api.jeebli.iq${blocked_path} blocked (HTTP ${CODE})."
done

echo "[OK] Phase 2 HTTPS domain cutover verified successfully."
