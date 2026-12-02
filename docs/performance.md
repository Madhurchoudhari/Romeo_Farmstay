# Romeo Farmstay — Performance & Load Testing Report

## 1. Search & Query Architecture

- **Batched Search (`SearchService.searchFarmhouses`):** Evaluates all active farmhouses, active `bookings`, active `inventory_holds`, `date_blocks`, and `price_rules` in batched queries without N+1 per-farmhouse round trips.
- **Database Exclusion Constraints (`btree_gist`):**
  - `bookings`: `EXCLUDE USING gist (farmhouse_id WITH =, daterange(check_in, check_out, '[)') WITH &&)` for active states (`CONFIRMED`, `CHECKED_IN`).
  - `inventory_holds`: `EXCLUDE USING gist (farmhouse_id WITH =, daterange(check_in, check_out, '[)') WITH &&)` for `status = 'ACTIVE'`.
  - `date_blocks`: `EXCLUDE USING gist (farmhouse_id WITH =, daterange(check_in, check_out, '[)') WITH &&)`.

## 2. Observed Benchmark Results

- **200 Farmhouses + 5,000 Bookings Batched Search (`apps/api/tests/phase2.test.ts`):**
  - Measured across test runs: **117.1ms – 155.0ms** (well below the **500ms p95** target).
- **Scale Load Test Scripts (Committed in `scripts/load/`):**
  - `scripts/load/seed-load-data.ts`: Seeds 500 farmhouses and 50,000 bookings (configurable via `LOAD_FARMHOUSE_COUNT` and `LOAD_BOOKINGS_PER_FH`).
  - `scripts/load/load-test.mjs`: Node.js concurrency runner for `GET /api/v1/public/search` and `GET /api/v1/health/ready` reporting `p50Ms`, `p95Ms`, `p99Ms`, and `rps`.
  - `scripts/load/search-load.k6.js`: `k6` ramp-up test (up to 50 VUs) asserting `p(95)<500` on search and `p(95)<100` on health.

## 3. Running Load & `EXPLAIN ANALYZE` Verification on Staging/VPS

```bash
# 1. Seed 500 farmhouses + 50,000 bookings (staging only)
pnpm --filter @romeo/api exec tsx ../../scripts/load/seed-load-data.ts

# 2. Run Node load test or k6
API_URL=http://127.0.0.1:4000 node scripts/load/load-test.mjs
k6 run -e API_URL=http://127.0.0.1:4000 scripts/load/search-load.k6.js

# 3. Inspect PostgreSQL query plan for overlapping bookings lookup
psql "$DATABASE_URL" -c "EXPLAIN ANALYZE SELECT farmhouse_id FROM bookings WHERE booking_state IN ('CONFIRMED', 'CHECKED_IN') AND daterange(check_in, check_out, '[)') && daterange('2027-06-10', '2027-06-12', '[)');"
```

## 4. Database Integrity Verification

Run at any time (and in post-deploy checks) via:

```bash
pnpm --filter @romeo/api exec tsx ../../scripts/verify-db-integrity.ts
```

This checks for overlapping confirmed bookings, overlapping active holds, `CAPTURED` payments on invalid booking states, and stale holds older than 10 minutes.
