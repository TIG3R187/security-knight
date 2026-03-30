#!/usr/bin/env bash

set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  bash scripts/linux/install-agent.sh \
    --manager-url https://manager.example.com \
    --api-key sk-live-server-001 \
    [--sensors nginx,fail2ban,authlog,syslog] \
    [--service-name security-knight-agent] \
    [--repo-dir /opt/security-knight]

This script assumes you are running it from a checked-out Security Knight repo on Linux.
It writes or updates the repo root .env file, installs a hardened systemd unit,
and runs the agent as a dedicated service user that can read common log groups.
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Run this installer as root so it can write the systemd service and read protected logs." >&2
    exit 1
  fi
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
SERVICE_NAME="security-knight-agent"
SERVICE_USER="security-knight"
MANAGER_URL=""
API_KEY=""
SENSORS="nginx,fail2ban,authlog,syslog"

ensure_service_user() {
  if ! id -u "${SERVICE_USER}" >/dev/null 2>&1; then
    useradd --system --create-home --home-dir /var/lib/security-knight --shell /usr/sbin/nologin "${SERVICE_USER}"
  fi

  for group_name in adm systemd-journal; do
    if getent group "${group_name}" >/dev/null 2>&1; then
      usermod -aG "${group_name}" "${SERVICE_USER}"
    fi
  done
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --manager-url)
      MANAGER_URL="$2"
      shift 2
      ;;
    --api-key)
      API_KEY="$2"
      shift 2
      ;;
    --sensors)
      SENSORS="$2"
      shift 2
      ;;
    --service-name)
      SERVICE_NAME="$2"
      shift 2
      ;;
    --repo-dir)
      REPO_DIR="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if [[ -z "${MANAGER_URL}" || -z "${API_KEY}" ]]; then
  usage
  exit 1
fi

require_root

cd "${REPO_DIR}"

if [[ ! -f "package.json" ]]; then
  echo "Could not find package.json in ${REPO_DIR}. Run this from the Security Knight repo checkout." >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "npm is required before running this installer." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "node is required before running this installer." >&2
  exit 1
fi

ensure_service_user

touch .env

upsert_env() {
  local key="$1"
  local value="$2"

  if grep -q "^${key}=" .env; then
    sed -i "s|^${key}=.*|${key}=${value}|" .env
  else
    printf '%s=%s\n' "${key}" "${value}" >> .env
  fi
}

upsert_env "MANAGER_URL" "${MANAGER_URL}"
upsert_env "AGENT_API_KEY" "${API_KEY}"
upsert_env "ENABLED_SENSORS" "${SENSORS}"
upsert_env "NGINX_LOG_PATH" "/var/log/nginx/access.log"
upsert_env "FAIL2BAN_LOG_PATH" "/var/log/fail2ban.log"
upsert_env "AUTH_LOG_PATH" "/var/log/auth.log"
upsert_env "SYSLOG_PATH" "/var/log/syslog"
upsert_env "GLOBAL_BLACKLIST_POLL_INTERVAL_MS" "60000"
upsert_env "GLOBAL_BLACKLIST_SYNC_LIMIT" "100"
upsert_env "AGENT_USER_AGENT" "SecurityKnightAgent/0.1"

npm install --omit=dev
chown -R "${SERVICE_USER}:${SERVICE_USER}" "${REPO_DIR}"

cat >/etc/systemd/system/${SERVICE_NAME}.service <<EOF
[Unit]
Description=Security Knight Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${SERVICE_USER}
Group=${SERVICE_USER}
WorkingDirectory=${REPO_DIR}
ExecStart=/usr/bin/env node apps/agent/src/index.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=full
ReadWritePaths=${REPO_DIR}
CapabilityBoundingSet=
LockPersonality=true

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now "${SERVICE_NAME}"
systemctl status "${SERVICE_NAME}" --no-pager

echo
echo "Agent installed."
echo "Repo: ${REPO_DIR}"
echo "Service: ${SERVICE_NAME}"
echo "Service user: ${SERVICE_USER}"
echo "Manager URL: ${MANAGER_URL}"
echo "Sensors: ${SENSORS}"
echo "Outbound safety: the agent tails local logs and only sends HTTPS requests to the manager."
