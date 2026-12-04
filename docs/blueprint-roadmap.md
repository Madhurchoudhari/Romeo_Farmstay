# Blueprint v1.1 → Implementation Roadmap

Gap analysis of `Farmhouse Booking Platform – Blueprint (1).1` vs current monorepo.
Status legend: ✅ done · ⚠️ partial · ❌ missing

---

## Phase A — Customer-facing gaps (highest user impact)

### A1. Public farmhouse detail API + page fix ✅
- **Done:** `GET /api/v1/public/farmhouses/:slug` (`FarmhouseService.getPublicFarmhouseBySlug`) returns profile, ordered media, amenities, policies, add-ons; only `isActive && isPublished` exposed. Web detail page + `generateMetadata` now use it via `webApi.getPublicFarmhouseBySlug`.
- **Problem:** `apps/web/src/app/farmhouses/[slug]/page.tsx` resolves the farmhouse by calling `/public/search?limit=100` and matching slug. No photos, amenities, policies, or house rules are exposed publicly.
- **Work:**
  - `GET /api/v1/public/farmhouses/:slug` → returns farmhouse profile, media (ordered), amenities, policies, price rules summary, booking mode, capacity rules, quote-ready fields.
  - Keep slug-based lookup; fall back to `id` param if needed.
  - Update web detail page + `generateMetadata` to use the new endpoint (fixes the limit-100 hack and enables real SEO per farmhouse).
  - Reuse `LiveQuotePanel` for availability/quote (already exists).
- **Files:** `apps/api/src/routes/v1/public.routes.ts`, new `farmhousePublic.service.ts` (or extend `farmhouse.service.ts`), `apps/web/src/app/farmhouses/[slug]/page.tsx`, `apps/web/src/lib/apiClient.ts`, shared schema in `packages/shared`.

### A2. Email notification provider ✅
- **Done:** `apps/api/src/providers/email.ts` — `MockEmailAdapter` + `SmtpEmailAdapter` (nodemailer). Env: `EMAIL_PROVIDER=mock|smtp`, `SMTP_HOST/PORT/USER/PASS/FROM` in `env.ts` + `.env.example`. `NotificationService` routes EMAIL channel through the adapter; booking confirm/request-approved/cancel events enqueue EMAIL alongside SMS. Mock logs the email in dev/test.
- **Problem:** `NotificationChannel.EMAIL` exists in schema/shared enums, but only `MockNotificationAdapter` handles non-PUSH channels. Blueprint requires email confirmations.
- **Work:**
  - Add `apps/api/src/providers/email.ts` with `EmailProvider` interface + `MockEmailAdapter` + `SmtpEmailAdapter` (nodemailer) — or Resend/SES if preferred (decision needed).
  - Env: `EMAIL_PROVIDER=mock|smtp`, `SMTP_HOST/PORT/USER/PASS/FROM`, add to `env.ts` schema + `.env.example`.
  - Wire into `NotificationService.processOutboxBatch` per-channel adapter map (SMS → MSG91, EMAIL → email provider, PUSH → Expo).
  - Audit where `NotificationService.enqueue` is called with EMAIL today — booking confirm/cancel/refund events should enqueue EMAIL + SMS.
- **Decision needed:** SMTP vs Resend vs SES; who sends (noreply@ domain).

### A3. Customer "My Bookings" list + account ✅
- **Done:** `GET /api/v1/customer/bookings` (paginated, `bookingState`/`paymentState` filters, own-customer scoped), `GET/PATCH /api/v1/customer/profile` (`CustomerService`). Web `/account` page shows profile card + booking list with inline detail + cancel.
- **Problem:** `customer.routes.ts` has only `GET /bookings/:id` — no list endpoint, no profile update.
- **Work:** `GET /api/v1/customer/bookings` (paginated, filter by status), `GET/PATCH /api/v1/customer/profile`, `GET /api/v1/customer/bookings/:id` timeline already partially there. Update `apps/web/src/app/account` + `/bookings` pages.

### A4. Reviews ⚠️
- Blueprint customer nav lists Reviews; schema has no `Review` model.
- **Work (phase 2 of customer gaps):** `Review` model (bookingId unique, rating, text, moderation status), `POST /customer/bookings/:id/review`, `GET /public/farmhouses/:slug/reviews`, display on detail page. Only allow review after COMPLETED checkout.

---

## Phase B — Offers & Coupons ✅

- **Done:**
  - Admin API: `GET/POST /admin/farmhouses/:id/coupons`, `PATCH/DELETE /admin/farmhouses/:id/coupons/:couponId`, `GET /admin/coupons/:couponId/usage` — tenant-scoped via `assertFarmhouseAccess` + `PermissionKey.COUPON_MANAGE` (new permission, seeded for FARMHOUSE_ADMIN).
  - Superadmin API: `GET/POST/PATCH/DELETE /superadmin/coupons` (global `farmhouseId=null` or per-farmhouse).
  - `CouponService` with audit logging on create/update/delete; code uniqueness enforced (409).
  - **Usage-limit fix:** `usedCount` was never incremented — now redeemed atomically inside `StateMachineService.transitionBooking` when a booking reaches CONFIRMED (booking row lock → no double count, snapshot coupon code lookup).
  - Admin UI `pages/admin/CouponsPage.tsx` + Superadmin UI `pages/superadmin/CouponsPage.tsx` with create/toggle/delete/usage stats; nav + routes wired.
  - Test: `COUPON-01` in `phase2.test.ts` (CRUD, dup code, tenant isolation, customer 403).

---

## Phase C — Admin & Superadmin coverage ⚠️

Current admin routes cover: farmhouse profile/media, bookings lifecycle, calendar, price rules, date blocks, booking settings, dashboard, device tokens, notifications list.
Superadmin routes cover: farmhouses CRUD/activate, admins + assignment, booking refund.

### C1. Missing admin endpoints — partially done
- ✅ `GET /api/v1/admin/customers` — customers with bookings at assigned farmhouse(s) (`AdminInsightsService.listCustomers`, booking counts scoped).
- ✅ `GET /api/v1/admin/payments` — transactions for assigned farmhouse(s) (detail endpoint still pending).
- ✅ `GET /api/v1/admin/reports/summary` — bookings-by-state + collected revenue, optional `farmhouseId`/`from`/`to`.
- ❌ `GET /api/v1/admin/refund-requests` review queue.
- ❌ `GET/PUT /admin/notification-settings`.

### C2. Missing superadmin endpoints — mostly done
- ✅ `GET /api/v1/superadmin/dashboard` — platform KPIs + recent bookings (`PlatformAdminService.getDashboard`).
- ✅ `GET /api/v1/superadmin/bookings` — all bookings; added `search` (reference/customer name/email/phone) to `listBookingsQuerySchema` + `BookingService.listAdminBookings`.
- ✅ `GET /api/v1/superadmin/customers` (list only; detail pending).
- ✅ `GET /api/v1/superadmin/transactions` — filter by status/date.
- ✅ `GET /api/v1/superadmin/audit-logs` — filter actor/action/entityType/date.
- ✅ `GET/PUT /api/v1/superadmin/settings` — whitelisted `SETTING_KEYS` only, audited.
- ✅ `GET /api/v1/superadmin/admins` — farmhouse-admin list with assignments + search/pagination.
- ❌ `POST /superadmin/notifications/broadcast`.

### C3. Admin UI pages ✅
- Done: Superadmin Dashboard, Bookings, Customers, Transactions, Audit Logs, Settings, Coupons; Farmhouse-admin Coupons, Customers, Payments, Reports. `AdminsManagePage` now uses the admins list endpoint (dropdowns instead of raw UUIDs). All routes + nav wired; `pnpm --filter @romeo/admin build` passes.

---

## Phase D — Modules with no schema yet (bigger builds)

Order by dependency; each needs Prisma model + migration + shared schemas + API + UI.

### D1. Subscriptions ⚠️ (settings keys exist, no model)
- `SubscriptionPlan` (name, price, billingCycle, limits: maxFarmhouses? maxBookings?), `FarmhouseSubscription` (planId, status TRIAL/ACTIVE/PAST_DUE/EXPIRED/SUSPENDED, currentPeriodEnd, graceUntil).
- Enforce `subscription.required_for_listing` + grace days on farmhouse publish/search visibility.
- Superadmin CRUD + farmhouse admin "view plan status". Renewal reminders via notification outbox.
- **Decision needed:** pricing model, what happens on expiry (unpublish vs read-only), trial length.

### D2. Website CMS ❌
- Models: `CmsPage` (slug, title, body JSON/HTML, seo fields, status DRAFT/PUBLISHED, version), `Banner`/`FeaturedFarmhouse` (or a `CmsSection` table).
- Superadmin CRUD + preview + publish; versioned & audited.
- Web: replace hardcoded `staticPages.ts` content with CMS fetch (keep static fallback), add banner/featured sections on home.

### D3. Support tickets ❌
- Models: `SupportTicket` (requesterType CUSTOMER/ADMIN, requesterId, subject, category, priority, status, assignedTo), `TicketMessage`, `TicketInternalNote`.
- Customer: `POST/GET /customer/support/tickets`. Admin: list/reply/assign scoped to farmhouse. Superadmin: all + assignment.
- SLA reminders via outbox (blueprint failure-mode: "admin never approves" → same pattern for tickets).

### D4. Reports & exports ❌
- After C1 report endpoints: scheduled CSV/PDF exports via BullMQ queue (blueprint reliability: exports in queue), superadmin global + admin scoped.

### D5. Audit log read APIs (part of C2) + ensure every new mutation writes AuditLog entries.

---

## Phase E — Hardening / launch gates (blueprint §09)

- Load test search + checkout; verify suggestion engine stays single-query at scale.
- Security pass: IDOR tests per new endpoint, rate limits on new public routes, redact PII in logs.
- Reconciliation dashboard alerts (`ALERT_WEBHOOK_URL` exists — wire payment-mismatch + webhook-backlog alerts).
- Backup/restore runbook (docs/runbooks exists — extend).
- UAT checklist per blueprint QA gates (AVAIL-05/06/07 already have tests? verify `apps/web/tests/search.test.tsx` + `apps/api/tests`).

---

## Cross-cutting decisions needed from business owner

| # | Decision | Affects |
|---|---|---|
| 1 | Email provider (SMTP / Resend / SES) + sender domain | A2 |
| 2 | Subscription pricing, trial, expiry behaviour | D1 |
| 3 | CMS scope for release 1 (pages only vs banners/featured too) | D2 |
| 4 | Support ticket channels (in-app only vs email integration) | D3 |
| 5 | Reports needed at launch vs phase 2 | C1/D4 |
| 6 | MSG91 plan must include OTP API (or switch to transactional SMS API) | integrations |

## Suggested execution order

1. ~~**A1**~~ ✅ · ~~**A2**~~ ✅ · ~~**A3**~~ ✅ · ~~**B**~~ ✅ — done
2. **C1/C2 remaining** — refund-request queue, notification settings, admins list, broadcast
3. **C3 remaining UI** — admin customers/payments/reports pages; superadmin customers/transactions/audit/settings pages
4. **D1** subscriptions → **D2** CMS → **D3** support → **D4** reports/exports
5. **E** hardening
