#!/bin/sh
# Ajan Ofisi kurulumu: macOS ve Linux
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js bulunamadı. 20 veya üstünü kur: https://nodejs.org" >&2
  exit 1
fi
exec node kur.mjs
