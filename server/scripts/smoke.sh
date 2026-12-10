#!/usr/bin/env bash
# Usage: pnpm dev (other terminal), then scripts/smoke.sh [base-url]
B=${1:-http://localhost:8787}; W=${WALLET:-9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM}
for p in /health /v1/assets /v1/assets/nvidia-xstock "/v1/news?ids=nvidia-xstock" /v1/news \
  "/v1/weekend-tape?ids=nvidia-xstock,gold-xstock" "/v1/brief?ids=nvidia-xstock,gold-xstock" /v1/portfolio/$W /v1/portfolio/bad; do
  echo "== $p"; curl -s -w '\n[%{http_code}]\n' "$B$p" | cut -c1-400
done
