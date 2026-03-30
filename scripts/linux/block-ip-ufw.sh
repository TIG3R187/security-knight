#!/usr/bin/env bash

set -euo pipefail

IP="${1:-}"

if [[ -z "${IP}" ]]; then
  echo "Usage: block-ip-ufw.sh <ip> [json-payload]" >&2
  exit 1
fi

if ! [[ "${IP}" =~ ^[0-9a-fA-F\.:]+$ ]]; then
  echo "Invalid IP: ${IP}" >&2
  exit 1
fi

if ! command -v ufw >/dev/null 2>&1; then
  echo "ufw is not installed." >&2
  exit 1
fi

if ufw status | grep -Fq "deny from ${IP}"; then
  exit 0
fi

ufw insert 1 deny from "${IP}" comment "security-knight"
