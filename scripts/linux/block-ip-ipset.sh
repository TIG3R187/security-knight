#!/usr/bin/env bash

set -euo pipefail

IP="${1:-}"
SET_NAME="${SECURITY_KNIGHT_IPSET_NAME:-security_knight}"

if [[ -z "${IP}" ]]; then
  echo "Usage: block-ip-ipset.sh <ip> [json-payload]" >&2
  exit 1
fi

if ! [[ "${IP}" =~ ^[0-9a-fA-F\.:]+$ ]]; then
  echo "Invalid IP: ${IP}" >&2
  exit 1
fi

if ! command -v ipset >/dev/null 2>&1; then
  echo "ipset is not installed." >&2
  exit 1
fi

ipset create "${SET_NAME}" hash:ip -exist
ipset add "${SET_NAME}" "${IP}" -exist
