# Runbook 04: PostgreSQL Backup & Restore

## RPO / RTO Targets
- **RPO:** <= 24 hours (daily automated `pg_dump` cron; <= 5 min if WAL archiving is enabled).
- **RTO:** <= 30 minutes.

## Routine Verification
1. Verify latest backup file and SHA-256 checksum in `/var/backups/romeo-farmstay/`.
2. Periodically test restore into a staging database:
   `TARGET_DATABASE_URL="postgresql://..." ./scripts/restore-db.sh /var/backups/romeo-farmstay/romeo_YYYYMMDDTHHMMSSZ.dump`

## Emergency Production Restore
1. Stop API and worker processes (`pm2 stop romeo-api romeo-worker`).
2. Take a safety snapshot of the current damaged DB if possible.
3. Run `./scripts/restore-db.sh <latest-verified-dump>`.
4. Run `pnpm exec tsx scripts/verify-db-integrity.ts`.
5. Start `pm2 start romeo-api romeo-worker` and run `./scripts/smoke-test.sh`.
