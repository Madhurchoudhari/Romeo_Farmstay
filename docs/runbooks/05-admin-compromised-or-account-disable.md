# Runbook 05: Compromised Admin Account / Immediate Revocation

## Symptoms
- Suspicious login IP, unauthorized price/date-block changes, or admin reports lost/stolen phone.

## Immediate Actions
1. **Disable Admin Account (Super Admin):** `PATCH /api/v1/superadmin/admins/:id/status` with `{ "isActive": false, "reason": "Suspected compromise" }`.
   - This immediately revokes ALL active `Session` rows for that user in the same DB transaction.
2. **Audit Review:** Query `audit_logs` for `actor_id = <adminId>` over the last 72 hours to inspect any farmhouse edits, booking approvals/cancellations, or price changes.
3. **Recovery:** Re-enable only after out-of-band identity verification, force password change (`POST /api/v1/auth/change-password`), and re-register mobile device push token.
