#!/usr/bin/env bash
set -euo pipefail

API_URL="${API_URL:-http://127.0.0.1:4000}"
WEB_URL="${WEB_URL:-http://127.0.0.1:3000}"
ADMIN_URL="${ADMIN_URL:-http://127.0.0.1:5188}"

echo "Checking API health..."
curl -fsS "${API_URL}/api/v1/health" | grep -q '"ok"'

echo "Checking API readiness..."
curl -fsS "${API_URL}/api/v1/health/ready" | grep -q '"database":"up"'

echo "Checking public search..."
curl -fsS "${API_URL}/api/v1/public/search?location=Lonavala&check_in=2027-06-10&check_out=2027-06-12&guests=2" | grep -q '"data"'

echo "Checking Customer Web..."
curl -fsS -I "${WEB_URL}" | grep -q "200"

echo "Checking Admin Panel..."
curl -fsS -I "${ADMIN_URL}" | grep -q "200"

echo "Smoke tests passed!"
