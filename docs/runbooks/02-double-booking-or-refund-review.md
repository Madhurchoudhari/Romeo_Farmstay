# Runbook 02: Double Booking Prevention & `REFUND_REVIEW` Handling

## Symptoms
- A customer paid after their 10-minute `InventoryHold` expired and another guest or admin block took the dates.
- Booking lands in `booking_state = REFUND_REVIEW` with `payment_state = PAID`.

## Diagnosis
1. Check `BookingStateHistory` and `AuditLog` for the booking ID to confirm hold expiry timestamp vs webhook capture timestamp.
2. Run `pnpm exec tsx scripts/verify-db-integrity.ts` to verify PostgreSQL `EXCLUDE USING gist` prevented any actual overlapping `CONFIRMED`/`CHECKED_IN` bookings.

## Recovery
1. Contact the affected customer immediately via phone/WhatsApp/email and offer alternative dates or another farmhouse.
2. If the customer prefers a refund, Super Admin initiates a full refund via `POST /api/v1/superadmin/bookings/:id/refund` (or Admin Panel -> Refunds).
3. Verify `payment_state` transitions to `REFUND_PENDING` -> `REFUNDED` once Razorpay confirms `refund.processed`.
