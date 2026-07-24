#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-codecanyon_package}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${ROOT_DIR}/${OUT_DIR}"

rm -rf "${TARGET}"
mkdir -p "${TARGET}/Documentation" "${TARGET}/Source_Code" "${TARGET}/Licensing"

cp "${ROOT_DIR}/codecanyon/Documentation/index.html" "${TARGET}/Documentation/index.html"
cp "${ROOT_DIR}/codecanyon/Licensing/ENVATO_LICENSE.txt" "${TARGET}/Licensing/ENVATO_LICENSE.txt"

rsync -a \
  --exclude ".git" \
  --exclude "node_modules" \
  --exclude "tmp" \
  --exclude ".env" \
  --exclude "${OUT_DIR}" \
  "${ROOT_DIR}/" "${TARGET}/Source_Code/"

echo "Created CodeCanyon package at ${TARGET}"
