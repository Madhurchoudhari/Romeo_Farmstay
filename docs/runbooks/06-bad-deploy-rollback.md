# Runbook 06: Bad Deployment & Rollback

## Symptoms
- `scripts/smoke-test.sh` fails after deploy, or 5xx spike appears in `/api/v1/health/metrics`.

## Application Rollback
1. Check out the previous known-good git tag/commit on the VPS.
2. Rebuild: `pnpm install --frozen-lockfile && pnpm build`.
3. Reload PM2: `pm2 reload deploy/ecosystem.config.cjs`.
4. Verify with `./scripts/smoke-test.sh`.

## Database Migration Rollback
- Prisma migrations are forward-only in production. Before running `prisma migrate deploy`, ensure daily backup ran (`./scripts/backup-db.sh`).
- If a migration breaks production, restore the pre-deploy backup (`./scripts/restore-db.sh`) and roll back the app code together.
