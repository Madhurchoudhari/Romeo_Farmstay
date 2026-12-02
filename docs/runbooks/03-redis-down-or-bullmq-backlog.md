# Runbook 03: Redis Down or BullMQ Queue Backlog

## Symptoms
- `GET /api/v1/health/ready` returns `503` with `checks.redis: "down"`.
- Hold expiry, notification outbox, or webhook workers stop processing.

## Diagnosis
1. Check Redis service: `sudo systemctl status redis-server` and `redis-cli -a "$REDIS_PASSWORD" ping`.
2. Inspect disk space (`df -h`) and Redis AOF persistence logs (`/var/log/redis/redis-server.log`).

## Recovery
1. Restart Redis: `sudo systemctl restart redis-server`.
2. Restart worker process: `pm2 restart romeo-worker`.
3. Verify `GET /api/v1/health/ready` returns `200` and check queue depths with `pnpm --filter @romeo/api exec tsx scripts/dlq-admin.ts list`.
4. Note: API OTP/rate-limiters have in-memory fallbacks, and `HoldService` enforces `expiresAt > now` at query time, so no double-booking occurs even while Redis is down.
