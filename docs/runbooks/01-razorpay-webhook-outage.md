# Runbook 01: Razorpay Webhook Outage / Missed Capture

## Symptoms
- Customers report money debited via UPI/card, but booking stays `INITIATED` / `PENDING_PAYMENT`.
- `GET /api/v1/health/metrics` shows rising `webhookDlqWaiting` or Razorpay dashboard shows failed webhook deliveries.

## Diagnosis
1. Check API logs for `correlationId` or `webhook` errors.
2. Inspect BullMQ DLQ: `pnpm --filter @romeo/api exec tsx scripts/dlq-admin.ts list`.
3. Verify `RAZORPAY_WEBHOOK_SECRET` matches the live Razorpay dashboard webhook secret and Nginx preserves raw body on `/api/v1/webhooks/razorpay`.

## Recovery
1. Fix the root cause (e.g. secret mismatch, Redis/DB outage).
2. Replay failed webhook jobs from DLQ: `pnpm --filter @romeo/api exec tsx scripts/dlq-admin.ts replay-webhook-dlq`.
3. Let `ReconciliationService` (`payment-reconciliation` queue, runs every 5 min) poll Razorpay for stale `CREATED`/`UNKNOWN` orders, or trigger manual reconciliation via Super Admin/worker.
4. Run `pnpm exec tsx scripts/verify-db-integrity.ts` to confirm zero `CAPTURED` payments without valid booking states.
