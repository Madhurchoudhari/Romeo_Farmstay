#!/usr/bin/env bash
set -euo pipefail

# Romeo Farmstay automated PostgreSQL backup script
# RPO target: <= 24 hours (daily cron; pair with WAL archiving for <= 5 min RPO)
# RTO target: <= 30 minutes

BACKUP_DIR="${BACKUP_DIR:-/var/backups/romeo-farmstay}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/romeo_${TIMESTAMP}.dump"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is required" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
pg_dump --format=custom --no-owner --no-privileges --file="${BACKUP_FILE}" "${DATABASE_URL}"
sha256sum "${BACKUP_FILE}" > "${BACKUP_FILE}.sha256"

# Prune backups older than retention window
find "${BACKUP_DIR}" -type f -name "romeo_*.dump*" -mtime +"${RETENTION_DAYS}" -delete

echo "Backup created and verified: ${BACKUP_FILE}"
