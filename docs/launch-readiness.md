# Romeo Farmstay — Product & Launch Readiness

## 1. Pre-Launch Product & Compliance Checklist

- **Legal & Trust Pages (`apps/web`):**
  - Terms & Conditions, Privacy Policy, Cancellation & Refund Policy, Contact/Support, and FAQ pages are live in `apps/web`.
- **GST & Invoice Fields:**
  - Booking price snapshots store tax breakdown (`taxPaise`, `subtotalPaise`, `totalPaise`, `currency='INR'`). Confirm GSTIN and registered business address on customer receipts before launch.
- **Data Retention, Deletion & Export:**
  - Customer PII (`name`, `phone`, `email`) is stored on `User` and `Booking` records; `AuditLog` retains immutable operational history. Define customer data-deletion SOP (anonymize `User` PII while retaining statutory accounting/GST records).
- **Support Channels:**
  - Publish WhatsApp/phone/email support hours on the website footer and booking confirmation screen.

---

## 2. Mobile Release Preparation (`apps/mobile`)

- **App Store / Play Store Assets:**
  - Finalize app icon (`1024x1024`), adaptive Android icon, splash screen, and brand palette in `apps/mobile/app.json`.
- **Android Signed AAB:**
  - Build production `.aab` via `eas build --platform android --profile production` (configured in `apps/mobile/eas.json`) with Play App Signing enabled.
  - Complete Google Play Data Safety form (Phone/Email auth, Push token, Crash logs; no third-party ad tracking).
- **iOS TestFlight & App Store:**
  - Build via `eas build --platform ios --profile production` with Apple Push Notification key (`.p8`), Face ID usage description (`NSFaceIDUsageDescription`), and upload to TestFlight for internal farmhouse-owner testing.

---

## 3. Farmhouse Owner UAT Plan

1. **Onboarding:** Super Admin creates Farmhouse + Farmhouse Admin account, assigns farmhouse, verifies email/password login on both `apps/admin` and `apps/mobile`.
2. **Inventory & Pricing:** Farmhouse Admin updates description, check-in/out times, seasonal/weekend price rules, and blocks an owner-stay weekend.
3. **Booking Lifecycle:**
   - Test 1 `INSTANT` booking (OTP -> Hold -> Payment -> Confirmed -> Check-in -> Check-out).
   - Test 1 `REQUEST_TO_BOOK` booking (Payment -> `REQUESTED` -> Push notification on mobile -> Admin Approve -> Confirmed).
   - Test 1 Admin Reject / Customer Cancel -> Verify refund status.
4. **Offline & Edge Cases:** Toggle airplane mode on mobile app -> verify offline banner + graceful retry; verify expired hold cannot be paid without `REFUND_REVIEW` protection.

---

## 4. Operational Runbooks Index

- [01-razorpay-webhook-outage.md](file:///e:/Romeofarmstay/docs/runbooks/01-razorpay-webhook-outage.md)
- [02-double-booking-or-refund-review.md](file:///e:/Romeofarmstay/docs/runbooks/02-double-booking-or-refund-review.md)
- [03-redis-down-or-bullmq-backlog.md](file:///e:/Romeofarmstay/docs/runbooks/03-redis-down-or-bullmq-backlog.md)
- [04-postgres-backup-restore.md](file:///e:/Romeofarmstay/docs/runbooks/04-postgres-backup-restore.md)
- [05-admin-compromised-or-account-disable.md](file:///e:/Romeofarmstay/docs/runbooks/05-admin-compromised-or-account-disable.md)
- [06-bad-deploy-rollback.md](file:///e:/Romeofarmstay/docs/runbooks/06-bad-deploy-rollback.md)
- [07-sms-or-email-provider-outage.md](file:///e:/Romeofarmstay/docs/runbooks/07-sms-or-email-provider-outage.md)
- [08-high-load-or-db-lock-contention.md](file:///e:/Romeofarmstay/docs/runbooks/08-high-load-or-db-lock-contention.md)

---

## 5. Manual User Checklist Before Go-Live

- [ ] Provision Ubuntu VPS in India + PostgreSQL 16 (`btree_gist`) + Redis 7 (`requirepass` + AOF).
- [ ] Point DNS (`romeofarmstay.in`, `www`, `admin`, `api`) and issue Let's Encrypt SSL certificates.
- [ ] Set production secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL`, `REDIS_URL`, `SENTRY_DSN`, `ALERT_WEBHOOK_URL`).
- [ ] Switch Razorpay to LIVE mode, register webhook URL + secret, and run a ₹1 live booking + refund test.
- [ ] Configure MSG91 DLT-approved OTP template and production SMTP credentials.
- [ ] Enable daily `scripts/backup-db.sh` cron and verify one restore test via `scripts/restore-db.sh`.
- [ ] Build & upload `apps/mobile` signed AAB to Play Console internal track and iOS IPA to TestFlight.
