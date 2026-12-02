# Runbook 07: SMS (MSG91) or Email Provider Outage

## Symptoms
- Customers do not receive OTP SMS, or `notification_outbox` rows accumulate in `FAILED` / `PENDING` state.

## Diagnosis
1. Check `notification_outbox` table for `last_error` and `attempts`.
2. Check MSG91 / SMTP provider status page and remaining SMS/email credits.

## Recovery
1. Notification worker retries failed outbox items with backoff. Once provider recovers, pending notifications drain automatically.
2. For OTP login issues during an SMS outage, monitor `OTP_RESEND_COOLDOWN_SECONDS` and coordinate with MSG91 support (DLT template ID / sender ID verification).
