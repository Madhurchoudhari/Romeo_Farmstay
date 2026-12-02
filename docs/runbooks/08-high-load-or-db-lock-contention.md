# Runbook 08: High Load or Database Lock Contention

## Symptoms
- Elevated p95 latency in `/api/v1/health/metrics` or `504 Request timed out` responses.

## Diagnosis
1. Inspect active PostgreSQL queries and locks:
   `SELECT pid, now() - query_start AS duration, state, wait_event_type, left(query, 120) FROM pg_stat_activity WHERE state != 'idle' ORDER BY duration DESC;`
2. Check `EXPLAIN ANALYZE` on slow queries and verify indexes on `bookings(farmhouse_id, check_in, check_out)` and `inventory_holds(farmhouse_id, status)`.

## Mitigation
1. Tighten rate limits via env (`PUBLIC_SEARCH_RATE_LIMIT_PER_MIN`, `CUSTOMER_CHECKOUT_RATE_LIMIT_PER_MIN`) and reload `romeo-api`.
2. Terminate stuck idle-in-transaction DB sessions if needed (`SELECT pg_terminate_backend(<pid>);`).
3. Scale `romeo-api` PM2 cluster instances if CPU-bound and PostgreSQL connections remain below `max_connections`.
