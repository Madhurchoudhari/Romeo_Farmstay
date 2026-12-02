#!/usr/bin/env bash
set -euo pipefail

# Romeo Farmstay PostgreSQL restore & verification script

BACKUP_FILE="${1:-}"
TARGET_DATABASE_URL="${TARGET_DATABASE_URL:-${DATABASE_URL:-}}"

if [[ -z "${BACKUP_FILE}" || ! -f "${BACKUP_FILE}" ]]; then
  echo "Usage: TARGET_DATABASE_URL=... $0 /path/to/romeo_TIMESTAMP.dump" >&2
  exit 1
fi

if [[ -z "${TARGET_DATABASE_URL}" ]]; then
  echo "ERROR: TARGET_DATABASE_URL or DATABASE_URL must be set" >&2
  exit 1
fi

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

pg_restore --clean --if-exists --no-owner --no-privileges --dbname="${TARGET_DATABASE_URL}" "${BACKUP_FILE}"
psql "${TARGET_DATABASE_URL}" -c "SELECT COUNT(*) AS farmhouses FROM farmhouses; SELECT COUNT(*) AS bookings FROM bookings;"

echo "Restore completed and verified from ${BACKUP_FILE}"
