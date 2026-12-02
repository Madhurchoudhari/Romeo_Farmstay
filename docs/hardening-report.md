# Romeo Farmstay — Phase 7 Security Hardening Report

## 1. Tenant Isolation & IDOR Audit Matrix

Every `/admin`, `/customer`, and `/superadmin` endpoint enforces:
1. `authenticate` (JWT signature + `Session.revokedAt === null` + `Session.expiresAt > now` + `User.isActive === true`)
2. `requirePermission(...)` (default-deny RBAC mapped in `RolePermission`)
3. Tenant scope enforcement (`TenantScopeService.assertFarmhouseAccess` / `BookingService` ownership filter / `customerId` match)

| Route Group | Endpoint | Auth | Permission | Tenant Check | Automated Test |
|---|---|---|---|---|---|
| Admin | `GET /api/v1/admin/farmhouses` | JWT + Session | `farmhouse:view_own` | `farmhouseAssignments` filter | Yes (`phase1`, `phase7.security`) |
| Admin | `GET /api/v1/admin/farmhouses/:id` | JWT + Session | `farmhouse:view_own` | `assertFarmhouseAccess(id)` | Yes (`phase1`, `phase7.security`) |
| Admin | `PATCH /api/v1/admin/farmhouses/:id` | JWT + Session | `farmhouse:update_own` | `assertFarmhouseAccess(id)` | Yes (`phase1`, `phase7.security`) |
| Admin | `GET /api/v1/admin/farmhouses/:id/media` | JWT + Session | `media:view_private_own_farmhouse` | `assertFarmhouseAccess(id)` | Yes (`phase1`, `phase7.security`) |
| Admin | `GET /api/v1/admin/bookings` | JWT + Session | `booking:view_own_farmhouse` | Assigned farmhouseIds filter | Yes (`phase1`, `phase7.security`) |
| Admin | `GET /api/v1/admin/bookings/:id` | JWT + Session | `booking:view_own_farmhouse` | `booking.farmhouseId` in assigned | Yes (`phase1`, `phase7.security`) |
| Admin | `GET /api/v1/admin/farmhouses/:id/calendar` | JWT + Session | `calendar:manage_own` | `assertFarmhouseAccess(id)` | Yes (`phase7.security`) |
| Admin | `GET/POST/PATCH/DELETE /api/v1/admin/farmhouses/:id/price-rules*` | JWT + Session | `pricing:manage_own` | `assertFarmhouseAccess(id)` + rule belongs to farmhouse | Yes (`phase7.security`) |
| Admin | `GET/POST/DELETE /api/v1/admin/farmhouses/:id/date-blocks*` | JWT + Session | `calendar:manage_own` | `assertFarmhouseAccess(id)` + block belongs to farmhouse | Yes (`phase7.security`) |
| Admin | `GET/PATCH /api/v1/admin/farmhouses/:id/booking-settings` | JWT + Session | `booking_settings:manage_own` | `assertFarmhouseAccess(id)` | Yes (`phase7.security`) |
| Admin | `POST /api/v1/admin/bookings/:id/approve` | JWT + Session | `booking:approve_reject_own` | `booking.farmhouseId` in assigned | Yes (`phase3`, `phase7.security`) |
| Admin | `POST /api/v1/admin/bookings/:id/reject` | JWT + Session | `booking:approve_reject_own` | `booking.farmhouseId` in assigned | Yes (`phase3`, `phase7.security`) |
| Admin | `POST /api/v1/admin/bookings/:id/cancel` | JWT + Session | `booking:cancel_own_farmhouse` | `booking.farmhouseId` in assigned | Yes (`phase3`, `phase7.security`) |
| Admin | `POST /api/v1/admin/bookings/:id/check-in` | JWT + Session | `booking:checkin_out_own` | `booking.farmhouseId` in assigned | Yes (`phase3`, `phase7.security`) |
| Admin | `POST /api/v1/admin/bookings/:id/check-out` | JWT + Session | `booking:checkin_out_own` | `booking.farmhouseId` in assigned | Yes (`phase3`, `phase7.security`) |
| Admin | `POST /api/v1/admin/bookings/:id/offline-payment` | JWT + Session | `payment:offline_record_own` | `booking.farmhouseId` in assigned | Yes (`phase3`, `phase7.security`) |
| Admin | `POST /api/v1/admin/bookings/:id/refund-request` | JWT + Session | `refund:request_own` | `booking.farmhouseId` in assigned | Yes (`phase3`, `phase7.security`) |
| Admin | `GET /api/v1/admin/dashboard` | JWT + Session | `farmhouse:view_own` | `assertFarmhouseAccess(farmhouseId)` | Yes (`phase6`, `phase7.security`) |
| Admin | `GET /api/v1/admin/notifications` | JWT + Session | `farmhouse:view_own` | Filtered to user's assigned farmhouses | Yes (`phase6`) |
| Admin | `POST/DELETE /api/v1/admin/device-tokens` | JWT + Session | `farmhouse:view_own` | Scoped to `auth.userId`; active token hijack blocked (`409`) | Yes (`phase6`, `phase7.security`) |
| Customer | `GET /api/v1/customer/bookings/:id` | JWT + Session | `booking:view_own_customer` | `booking.customerId === auth.userId` | Yes (`phase1`, `phase7.security`) |
| Customer | `GET /api/v1/customer/bookings/:ref/status` | JWT + Session | `booking:view_own_customer` | `booking.customerId === auth.userId` | Yes (`phase3`, `phase7.security`) |
| Customer | `POST /api/v1/customer/holds` | JWT + Session | `booking:view_own_customer` | Scoped to `auth.userId` | Yes (`phase2`, `phase7.concurrency`) |
| Customer | `POST /api/v1/customer/checkout` | JWT + Session | `booking:view_own_customer` | Hold belongs to `auth.userId` | Yes (`phase3`, `phase7.concurrency`) |
| Customer | `POST /api/v1/customer/bookings/:id/cancel` | JWT + Session | `booking:cancel_own_customer` | `booking.customerId === auth.userId` | Yes (`phase3`, `phase7.security`) |
| Super Admin | `GET/POST/PATCH /api/v1/superadmin/farmhouses*` | JWT + Session | `farmhouse:*` | Super Admin only (`403` for Farmhouse Admin) | Yes (`phase1`, `phase7.security`) |
| Super Admin | `POST/PATCH /api/v1/superadmin/admins*` | JWT + Session | `admin:*` | Super Admin only; disabling admin revokes all sessions | Yes (`phase1`) |
| Super Admin | `POST /api/v1/superadmin/bookings/:id/refund` | JWT + Session | `refund:initiate_any` | Super Admin only | Yes (`phase3`) |

---

## 2. Security Fixes Applied in Phase 7

1. **Duplicate Route Cleanup (`apps/api/src/routes/v1/auth.routes.ts`):** Removed triplicate `/change-password`, `/sessions`, and `/sessions/:id` route definitions.
2. **Rate Limiting & Brute-Force Lockout (`apps/api/src/middleware/rateLimit.ts`, `auth.service.ts`, `public.routes.ts`, `customer.routes.ts`):**
   - Added Redis-backed (with in-memory fallback) rate limiters on `/auth/admin/login`, `/auth/otp/request`, `/auth/otp/verify`, `/public/search`, `/customer/holds`, and `/customer/checkout`.
   - Added per-email failed-login lockout (10 failed attempts / 15 min -> `429 RATE_LIMITED`) with `AUTH_LOGIN_LOCKED` audit logging.
3. **Refresh Token Reuse Detection (`apps/api/src/services/auth.service.ts`):** Reusing a previously rotated refresh token immediately revokes the entire session (`revokedAt = now`) and logs `AUTH_REFRESH_REUSE_DETECTED`.
4. **Strong Password Policy (`packages/shared/src/schemas/auth.ts`, `admin.ts`, `mobile.ts`):** Enforced uppercase + lowercase + digit + special character (8–128 chars) on admin creation and password changes.
5. **Cross-User Device Token Hijack Prevention (`apps/api/src/services/deviceToken.service.ts`):** Rejects registering an active push token already owned by another user (`409 CONFLICT`).
6. **CSP & Security Headers (`apps/api/src/app.ts`, `apps/web/next.config.ts`, `deploy/nginx/romeo-farmstay.conf`):** Explicit Content-Security-Policy, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `trust proxy` configuration.

---

## 3. Payment & Webhook Safety Review

- **Raw Body HMAC Verification:** `/api/v1/webhooks/razorpay` is mounted before `express.json()` using `express.raw({ type: 'application/json', limit: '1mb' })` so HMAC-SHA256 verification uses the exact raw bytes.
- **Deduplication & Parallel Safety:** `WebhookService` persists `payment_webhook_events` by unique `eventId` and executes state transitions inside `FOR UPDATE` transactions (`StateMachineService`).
- **Amount & Currency Check:** Webhook processor checks captured amount and `INR` currency against `PaymentOrder`.
- **Lost Inventory Recovery:** Late captures after `InventoryHold` expiration transition to `booking_state = REFUND_REVIEW` rather than overbooking (`23P01` exclusion constraint).
- **Refund Finality:** Bookings are marked `REFUNDED` only after gateway confirmation (`refund.processed` webhook or confirmed adapter response).
- **Reconciliation:** BullMQ `payment-reconciliation` worker polls stale `CREATED`/`UNKNOWN` orders every 5 minutes.

---

## 4. Dependency Audit (`pnpm audit --prod`) & Residual Risks

- `pnpm audit --prod` reported **54 advisories** (1 critical, 38 high, 15 moderate), concentrated in transitive `@expo/cli` / `expo` build-time dependencies (`tar`, `glob`, `minimatch`) inside `apps/mobile` rather than the runtime Express API server.
- **Residual Risks:**
  1. **API-only / Static File Storage:** Media upload currently stores URLs/metadata; when connecting S3/R2 pre-signed uploads in production, enforce MIME magic-byte checks and private bucket ACLs with short-lived signed GET URLs for `isPrivate = true` documents.
  2. **In-Memory Rate-Limit Fallback:** If Redis is down, rate limits fall back to per-process memory (`1` worker instance). Keep Redis monitored via `/api/v1/health/ready`.
  3. **Expo Transitive Advisories:** Upgrade `expo` / `@expo/cli` on the next minor SDK release before publishing EAS production builds; not exposed at runtime on the API/Web servers.
