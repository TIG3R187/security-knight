#!/usr/bin/env bash
set -euo pipefail
# Downloads only the agent package into a root-owned installation. No manager secrets are copied.
MANAGER_URL=""; API_KEY=""; KEY_FILE=""; REF="main"
SENSORS="nginx,fail2ban,authlog,syslog"
INSTALL_DIR="/opt/security-knight-agent"
usage() { echo 'Usage: sudo bash install-agent.sh --manager-url https://knight.example.com --key-file /root/knight-agent.key [--api-key KEY] [--ref COMMIT] [--sensors nginx,fail2ban,authlog,syslog]'; }
while [[ $# -gt 0 ]]; do
  case "$1" in
    --manager-url|--api-key|--key-file|--ref|--sensors)
      [[ $# -ge 2 ]] || { usage; exit 1; }
      case "$1" in
        --manager-url) MANAGER_URL="$2";; --api-key) API_KEY="$2";; --key-file) KEY_FILE="$2";;
        --ref) REF="$2";; --sensors) SENSORS="$2";;
      esac; shift 2;;
    --help|-h) usage; exit 0;;
    *) usage; exit 1;;
  esac
done
[[ "${EUID}" -eq 0 ]] || { echo 'Run as root to install the dedicated service.' >&2; exit 1; }
for command_name in node npm curl tar systemctl useradd; do
  command -v "${command_name}" >/dev/null || { echo "Missing prerequisite: ${command_name}" >&2; exit 1; }
done
node -e 'const [major,minor]=process.versions.node.split(".").map(Number);if(major!==24||minor<13)process.exit(1)' || { echo 'Install Node.js 24 LTS (24.13+) first.' >&2; exit 1; }
if [[ -n "${KEY_FILE}" ]]; then API_KEY="$(head -n 1 "${KEY_FILE}" | tr -d '\r\n')"; fi
[[ "${API_KEY}" =~ ^sk_agent_[a-f0-9]{64}$ ]] || { echo 'Provide a valid key from your manager with --key-file or --api-key.' >&2; exit 1; }
[[ "${REF}" =~ ^[a-zA-Z0-9._-]+$ ]] || { echo 'Invalid source ref.' >&2; exit 1; }
[[ "${SENSORS}" =~ ^(nginx|fail2ban|authlog|syslog)(,(nginx|fail2ban|authlog|syslog))*$ ]] || { echo 'Invalid sensors.' >&2; exit 1; }
node --input-type=module -e 'const u=new URL(process.argv[1]); if(u.username||u.password||u.search||u.hash||u.pathname!=="/"||!(u.protocol==="https:"||(u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname))))process.exit(1)' "${MANAGER_URL}" || { echo 'Use an HTTPS manager origin (HTTP allowed only for loopback).' >&2; exit 1; }
NODE_BIN="$(command -v node)"
WORK_DIR="$(mktemp -d /var/tmp/security-knight-install.XXXXXXXX)"
trap 'rm -rf -- "${WORK_DIR}"' EXIT
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_AGENT="${SCRIPT_DIR}/../../apps/agent"
mkdir -p "${INSTALL_DIR}"
if [[ -f "${SOURCE_AGENT}/package-lock.json" ]]; then
  cp -R "${SOURCE_AGENT}/src" "${SOURCE_AGENT}/package.json" "${SOURCE_AGENT}/package-lock.json" "${INSTALL_DIR}/"
else
  curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 "https://github.com/TIG3R187/security-knight/archive/${REF}.tar.gz" -o "${WORK_DIR}/source.tar.gz"
  tar -xzf "${WORK_DIR}/source.tar.gz" --wildcards --strip-components=3 -C "${INSTALL_DIR}" '*/apps/agent/*'
fi
cd "${INSTALL_DIR}"
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
if ! id security-knight >/dev/null 2>&1; then useradd --system --home-dir /var/lib/security-knight --shell /usr/sbin/nologin security-knight; fi
for group_name in adm systemd-journal; do
  if getent group "${group_name}" >/dev/null; then usermod -aG "${group_name}" security-knight; fi
done
mkdir -p /var/lib/security-knight
chown security-knight:security-knight /var/lib/security-knight
chmod 700 /var/lib/security-knight
umask 077
ENV_FILE=/etc/security-knight-agent.env
if [[ -f "${ENV_FILE}" ]]; then cp "${ENV_FILE}" "${ENV_FILE}.previous"; fi
AUTH_PATH=/var/log/auth.log
SYSLOG_PATH=/var/log/syslog
if [[ ! -f "${AUTH_PATH}" && -f /var/log/secure ]]; then AUTH_PATH=/var/log/secure; fi
if [[ ! -f "${SYSLOG_PATH}" && -f /var/log/messages ]]; then SYSLOG_PATH=/var/log/messages; fi
cat >"${ENV_FILE}" <<EOF
MANAGER_URL=${MANAGER_URL}
AGENT_API_KEY=${API_KEY}
AGENT_QUEUE_PATH=/var/lib/security-knight/agent-spool.sqlite
ENABLED_SENSORS=${SENSORS}
NGINX_LOG_PATH=/var/log/nginx/access.log
FAIL2BAN_LOG_PATH=/var/log/fail2ban.log
AUTH_LOG_PATH=${AUTH_PATH}
SYSLOG_PATH=${SYSLOG_PATH}
EOF
cat >/etc/systemd/system/security-knight-agent.service <<EOF
[Unit]
Description=Security Knight log monitoring agent
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
User=security-knight
Group=security-knight
WorkingDirectory=${INSTALL_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=${NODE_BIN} src/index.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/var/lib/security-knight
CapabilityBoundingSet=
LockPersonality=true
UMask=0077
[Install]
WantedBy=multi-user.target
EOF
chmod 644 /etc/systemd/system/security-knight-agent.service
systemctl daemon-reload
systemctl enable security-knight-agent
systemctl restart security-knight-agent
echo 'Agent installed. Read sensor health in your dashboard; inspect local service logs with journalctl -u security-knight-agent.'
echo 'Configure alternate log paths in /etc/security-knight-agent.env and restart the service. No firewall rules were changed.'
