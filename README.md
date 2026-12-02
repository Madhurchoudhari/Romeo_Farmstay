# Romeo Farmstay

Multi-farmhouse booking SaaS foundation built with TypeScript, Node.js/Express, PostgreSQL (Prisma + raw SQL `btree_gist` constraints), Redis/BullMQ, and Zod.

## Monorepo Structure

- `apps/api`: REST API (`/api/v1`) with auth, RBAC, tenant isolation, audit logging, availability/pricing engines, smart search, checkout, Razorpay webhooks, refunds, reconciliation, and notification outbox.
- `apps/web`: Customer website (Next.js App Router + TypeScript + Tailwind + TanStack Query + Zod).
- `apps/admin`: Unified Super Admin & Farmhouse Admin web panel (React + TypeScript + Vite + Tailwind + TanStack Query + React Hook Form + Zod).
- `apps/mobile`: Farmhouse Admin mobile app (Expo React Native + TypeScript + React Navigation + TanStack Query).
- `packages/shared`: Shared Zod schemas, enums, constants, and TypeScript types (reusable by React Native mobile app).

## Prerequisites

- Node.js >= 20
- pnpm >= 10
- PostgreSQL 16+ (local or via `docker-compose.yml`)
- Redis 7+ (optional for API & tests; required for BullMQ background workers)

## Setup & One-Command Dev Start

1. Copy `.env.example` to `.env` (and `apps/api/.env`) and adjust credentials.
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Generate Prisma client, migrate, seed, and start the API:
   ```bash
   pnpm db:generate
   pnpm db:migrate
   pnpm db:seed
   pnpm dev
   ```

## Running Tests

```bash
pnpm test
```

Run a specific phase test suite:
```bash
pnpm --filter @romeo/api exec vitest run tests/phase3.test.ts
```

## Admin Panel (`apps/admin`)

### Running the Admin App
Start the API (`pnpm dev`) and in a second terminal run:
```bash
pnpm --filter @romeo/admin dev
```
Open `http://localhost:5174` (Vite proxies `/api` to `http://localhost:4000` by default).

### Admin Env Vars (`apps/admin/.env`, optional)
- `VITE_API_BASE_URL` (defaults to `/api/v1` via Vite proxy)

### Admin Folder Structure (`apps/admin/src`)
- `styles/theme.css`: Central CSS variables for all brand colours (`#1F4D3A`, `#F6EFE2`, `#D9774A`, `#E8B04A`), fonts (`Fraunces`, `Inter`), and radii.
- `lib/`: Typed API client with single-flight refresh (`apiClient.ts`), INR/timezone formatters (`format.ts`), and `BookingState`/`PaymentState` maps (`statusMaps.ts`).
- `auth/`: In-memory access token + `sessionStorage` refresh token (`AuthContext.tsx`) and role guards (`ProtectedRoute.tsx`).
- `components/`: `AppShell.tsx` (responsive sidebar/drawer + farmhouse switcher), `ConfirmActionDialog.tsx`, `StatusChip.tsx`, `ui/` primitives.
- `pages/admin/`: `BookingsListPage`, `BookingDetailPage`, `CalendarPage` (`react-big-calendar`), `PricingPage`, `MyFarmhousePage`.
- `pages/superadmin/`: `FarmhousesPage`, `AdminsManagePage`.

### Role-to-Navigation Mapping
- **`FARMHOUSE_ADMIN`:** Sees *Bookings*, *Calendar & Blocks*, *Pricing & Quote*, and *My Farmhouse*, plus the header Farmhouse Switcher if assigned multiple farmhouses.
- **`SUPER_ADMIN`:** Sees *Farmhouses* and *Admin Users & Refunds*.
- Attempting to visit an unauthorized route redirects to `/403` (backend still enforces RBAC + tenant isolation on every request).

### Admin Tests
```bash
# Unit & component tests (Vitest + React Testing Library)
pnpm --filter @romeo/admin test

# Playwright E2E smoke tests (requires API + Admin dev servers running)
pnpm --filter @romeo/admin test:e2e
```

### Missing API Endpoints (Deferred Screens — No Fake Data)
- **Auth:** `GET /api/v1/auth/me`, `POST /api/v1/auth/change-password`
- **Farmhouse Admin:** `GET /api/v1/admin/dashboard`, `POST/DELETE /api/v1/admin/farmhouses/:id/media`, amenities/policies CRUD, `GET /api/v1/admin/customers`, `GET /api/v1/admin/payments`, coupons CRUD, reports/CSV export, support tickets, notifications list.
- **Super Admin:** `GET /api/v1/superadmin/dashboard`, `GET /api/v1/superadmin/admins`, `GET /api/v1/superadmin/bookings`, `GET /api/v1/superadmin/customers`, `GET /api/v1/superadmin/transactions` (reconcile/refund-review queue), `GET/PATCH /api/v1/superadmin/settings`, `GET /api/v1/superadmin/audit-logs`.

## Customer Website (`apps/web`)

### Running `apps/web`
Start the API (`pnpm dev`) and in a second terminal run:
```bash
pnpm --filter @romeo/web dev
```
Open `http://localhost:3000`.

### Env Vars (`apps/web/.env.local`, optional)
- `API_INTERNAL_URL` (server-side proxy origin, defaults to `http://localhost:4000`)
- `NEXT_PUBLIC_API_BASE_URL` (defaults to `/api/v1`)
- `NEXT_PUBLIC_SITE_URL` (for `sitemap.xml` / `robots.txt`, defaults to `http://localhost:3000`)
- `NEXT_PUBLIC_RAZORPAY_KEY_ID` (public Razorpay key ID only; never put secrets in `apps/web`)

### Rendering Strategy per Page
- `/` (Home) & `/farmhouses/[slug]` (Detail): **SSR / ISR** (`revalidate = 120`) for SEO (`generateMetadata`, Open Graph, JSON-LD `LodgingBusiness`, `sitemap.ts`), paired with client-side live quote widgets.
- `/about`, `/contact`, `/faq`, `/terms`, `/privacy`, `/cancellation-policy`: **Static (SSG)** from CMS-ready markdown content (`src/content/staticPages.ts`).
- `/search`, `/checkout`, `/bookings/[ref]/status`, `/bookings/[ref]/confirmation`, `/account`: **Client-rendered** with TanStack Query and `sessionStorage` draft persistence.

### Customer Web Tests
```bash
pnpm --filter @romeo/web test
pnpm --filter @romeo/web test:e2e
```

### Missing Public / Customer Endpoints
- `GET /api/v1/public/farmhouses/:slug`, `GET /api/v1/public/locations`, `GET /api/v1/public/offers`, `GET /api/v1/public/faqs`, `GET /api/v1/public/farmhouses/:id/reviews`
- `GET /api/v1/customer/bookings`, `GET/PATCH /api/v1/customer/profile`, `POST /api/v1/customer/bookings/:id/reviews`, `GET/POST /api/v1/customer/support-tickets`

## Farmhouse Admin Mobile App (`apps/mobile`)

### Monorepo & Metro Setup
`apps/mobile/metro.config.js` sets `watchFolders = [monorepoRoot]`, `resolver.nodeModulesPaths` to both `apps/mobile/node_modules` and root `node_modules`, and `unstable_enablePackageExports = true` so Metro resolves `@romeo/shared` cleanly in the pnpm workspace.

### Env Vars (`apps/mobile/.env`)
- `EXPO_PUBLIC_API_URL`:
  - Android Emulator: `http://10.0.2.2:4000/api/v1`
  - iOS Simulator: `http://localhost:4000/api/v1`
  - Real Phone (same Wi-Fi): `http://<YOUR_LAPTOP_LAN_IP>:4000/api/v1` (or `https://<ngrok-host>/api/v1`)
- `EXPO_PUBLIC_ADMIN_WEB_URL`: Web admin panel URL (for reports/bulk pricing link)
- `EXPO_PUBLIC_SENTRY_DSN`: Optional Sentry DSN (PII redacted before reporting)

### Running `apps/mobile` (Development Builds)
1. **Android Emulator:**
   ```bash
   pnpm --filter @romeo/mobile android
   ```
2. **Real Android Phone (USB or Same-WiFi LAN IP):**
   - **USB:** Connect phone with USB debugging enabled, run `adb reverse tcp:4000 tcp:4000`, set `EXPO_PUBLIC_API_URL=http://localhost:4000/api/v1`, then `pnpm --filter @romeo/mobile android`.
   - **Wi-Fi LAN:** Set `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:4000/api/v1`, start API (`pnpm dev`), and run `pnpm --filter @romeo/mobile start`.
3. **iOS Simulator (macOS):**
   ```bash
   pnpm --filter @romeo/mobile ios
   ```

### Firebase Push Setup (`FCM` / `APNs`)
1. Create a project in [Firebase Console](https://console.firebase.google.com/).
2. Add an **Android app** with package name `com.romeofarmstay.admin`, download `google-services.json`, and place it at `apps/mobile/google-services.json`.
3. Add an **iOS app** with bundle ID `com.romeofarmstay.admin`, download `GoogleService-Info.plist`, and place it at `apps/mobile/GoogleService-Info.plist` (upload APNs key in Firebase Project Settings -> Cloud Messaging).
4. `apps/mobile/app.config.ts` automatically picks up both files when present.

### Building a Preview APK
- **Using EAS:** `npx eas build -p android --profile preview`
- **Local Gradle APK:** `cd apps/mobile && npx expo prebuild --platform android && cd android && ./gradlew assembleRelease`

### Mobile Tests & Maestro Smoke Flow
```bash
pnpm --filter @romeo/mobile test
maestro test apps/mobile/e2e/smoke.yaml
```

## Booking State Machine (SRS Section 7)

```mermaid
stateDiagram-v2
    [*] --> HOLD
    HOLD --> PENDING_PAYMENT: Instant Checkout
    HOLD --> REQUESTED: Request-to-Book
    PENDING_PAYMENT --> CONFIRMED: Webhook / Verified Capture
    PENDING_PAYMENT --> PAYMENT_FAILED: Payment Failed
    PENDING_PAYMENT --> EXPIRED: Hold/Payment TTL Expired
    PENDING_PAYMENT --> REFUND_REVIEW: Late Capture After Dates Lost
    REQUESTED --> APPROVED: Admin Approves (Order Created)
    REQUESTED --> REJECTED: Admin Rejects
    REQUESTED --> EXPIRED: Request TTL Expired
    APPROVED --> CONFIRMED: Payment Captured
    CONFIRMED --> CHECKED_IN: Admin Check-In
    CHECKED_IN --> COMPLETED: Admin Check-Out
    CONFIRMED --> CANCELLED: Customer/Admin Cancel
    CANCELLED --> REFUND_PENDING: Refund Queued
    REFUND_PENDING --> REFUNDED: Gateway Confirmed
    REJECTED --> REFUND_PENDING: If Payment Collected
```

## Phase 3 Endpoints (`/api/v1`)

### Customer OTP & Checkout
- **`POST /api/v1/auth/otp/request`** `{ "phone": "+919811111111" }` -> `{ "data": { "expiresInSeconds": 300, "resendCooldownSeconds": 30 } }`
- **`POST /api/v1/auth/otp/verify`** `{ "phone": "+919811111111", "otp": "123456" }` -> `{ "data": { "accessToken": "...", "refreshToken": "...", "user": { ... } } }`
- **`POST /api/v1/customer/checkout`** (`Idempotency-Key` header or `idempotencyKey` body):
  ```json
  {
    "holdId": "<uuid>",
    "name": "Aarav Sharma",
    "phone": "+919811111111",
    "email": "aarav@example.com",
    "idempotencyKey": "chk-12345678"
  }
  ```
  Returns:
  ```json
  {
    "data": {
      "bookingId": "...",
      "referenceCode": "RF-...",
      "booking_state": "PENDING_PAYMENT",
      "payment_state": "INITIATED",
      "amount_due_now": 2400000,
      "amount_due_later": 0,
      "expires_at": "2026-12-02T11:00:00.000Z",
      "razorpayOrder": { "id": "order_...", "amount": 2400000, "currency": "INR" }
    }
  }
  ```
- **`GET /api/v1/customer/bookings/:ref/status`** — authoritative server state; polls Razorpay server-side (rate-limited) if still pending.
- **`POST /api/v1/customer/bookings/:id/cancel`** `{ "reason": "Change of plans" }`

### Farmhouse Admin & Super Admin Lifecycle
- `POST /api/v1/admin/bookings/:id/approve`
- `POST /api/v1/admin/bookings/:id/reject` (`reason` required)
- `POST /api/v1/admin/bookings/:id/cancel` (`reason` required)
- `POST /api/v1/admin/bookings/:id/check-in` & `POST /api/v1/admin/bookings/:id/check-out`
- `POST /api/v1/admin/bookings/:id/offline-payment` `{ "amountPaise": 500000, "mode": "UPI", "reference": "UTR12345" }`
- `POST /api/v1/admin/bookings/:id/refund-request` `{ "reason": "Guest requested" }`
- `POST /api/v1/superadmin/bookings/:id/refund` `{ "reason": "Approved exception", "amountPaise": 500000 }`

### Razorpay Webhooks & Real Test Mode Setup
- **`POST /api/v1/webhooks/razorpay`** — reads raw JSON buffer, verifies `x-razorpay-signature` HMAC-SHA256 against `RAZORPAY_WEBHOOK_SECRET`, deduplicates via `payment_webhook_events.gateway_event_id`, and processes via BullMQ.
- **Testing with real Razorpay TEST keys + ngrok:**
  1. Set `PAYMENT_GATEWAY=razorpay`, `RAZORPAY_KEY_ID=rzp_test_...`, `RAZORPAY_KEY_SECRET=...`, `RAZORPAY_WEBHOOK_SECRET=...` in `apps/api/.env`.
  2. Start the API (`pnpm dev`) and expose port `4000`: `ngrok http 4000`.
  3. In Razorpay Dashboard (Test Mode -> Webhooks), add `https://<ngrok-host>/api/v1/webhooks/razorpay` with events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`.

## Assumptions

1. **Single-Unit Inventory & State Machine:** All booking and payment state transitions go through `StateMachineService.transitionBooking` with a PostgreSQL `FOR UPDATE` row lock. `CAPTURED`/`PAID` payments can never be downgraded to `FAILED` by late webhooks.
2. **Configurable Settings:** Hold TTL, Request-to-Book expiry, payment link expiry, reconciliation stale window, advance payment policy, and cancellation cutoffs are stored in `settings`.
3. **Currency & Precision:** All monetary values are integer paise (`INR`), never floats.
4. **Mock Adapters in Tests:** `MockRazorpayAdapter`, `MockSmsAdapter`, and `MockNotificationAdapter` are used in automated tests so no external network calls occur.
5. **Redis Fallback:** When Redis is unavailable in local tests, OTP storage/rate-limits fall back to in-memory stores and webhook/outbox processors can be invoked directly.
