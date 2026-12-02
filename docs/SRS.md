# Romeo Farmstay: Farmhouse Booking Platform SRS

Version 1.1 · 01 Dec 2026 · Multi-farmhouse SaaS
Interfaces: Customer website, Super Admin web panel, Farmhouse Admin web panel, Admin Android/iOS apps (apps come later, React Native).

**Core rule:** one shared backend and database serve all interfaces. Farmhouse Admins manage only assigned farmhouse data. Customers book from the public website. Super Admin has platform-wide oversight.

Items marked **Decision required** must be configurable (DB/settings), never hardcoded.

---

## 1. Scope and assumptions

| Interface | Primary user | Purpose |
|---|---|---|
| Customer website | Customer / visitor | Discover farmhouses, check live availability, book, pay, manage own reservations, raise support requests |
| Super Admin web panel | Super Admin | Onboard farmhouses and admins; oversee bookings, customers, transactions, offers, subscriptions, CMS, logs, support |
| Farmhouse Admin web panel | Farmhouse Admin | Manage assigned farmhouse profile, availability, prices, bookings, customers, payments, offers, reports, support |
| Android / iOS apps | Farmhouse Admin | Mobile access to admin tasks. Same backend and permissions as web panel |

**Out of scope for release 1:** customer mobile apps; Airbnb/Booking.com channel managers, dynamic competitor pricing, smart locks; multi-currency, multi-country tax, franchise hierarchies; separate website/backend per farmhouse.

**Terminology:** "Admin" = Farmhouse Admin. "Super Admin" = platform operator. A farmhouse is the tenant/business unit owning its bookings, pricing, calendar and operational customer records.

**Assumptions to confirm (make configurable):**
- One booking = one farmhouse and one continuous date range. No multi-farmhouse cart in release 1.
- Check-in date inclusive, check-out date exclusive. 10 Dec to 11 Dec consumes only the night of 10 Dec.
- Per farmhouse setting: Instant Booking or Request-to-Book.
- Online payment supported. Cash/offline payment may be recorded by authorised Admin users with audit trail.
- SMS OTP verifies customer mobile number. WhatsApp OTP not required.
- Admin mobile apps are management apps only.

---

## 2. Role model and access boundaries

| Role | Scope | Can do | Must not do |
|---|---|---|---|
| Super Admin | Platform-wide | Create/update/deactivate farmhouses; create/assign admins; view all records; manage global settings, subscription, support | Silently alter a captured payment or erase audit history. Sensitive actions need confirmation and logs |
| Farmhouse Admin | Assigned farmhouse(s) only | Manage assigned farmhouse profile, bookings, calendar, pricing, customers, offers, reports, staff if enabled | Access another farmhouse's data, global settings, other admins' accounts, platform-wide reports, subscription controls |
| Customer | Own account and bookings | Browse public listings; create booking; pay; view/cancel eligible own bookings; review completed stays; raise support requests | See other customers, internal admin notes, private farmhouse data, admin functions |

**Identity and access rules**
- Role-based permissions plus resource ownership checks. An Admin must also be assigned to the farmhouse being accessed.
- Derive allowed farmhouse IDs from the authenticated server-side session/token and DB membership. Never trust a `farmhouse_id` sent by the browser as proof of access.
- Check permission on every API request, including exports, file downloads, calendar endpoints, background jobs and mobile APIs.
- Default-deny: new actions are unavailable until explicitly granted. Least privilege for staff sub-roles if enabled.
- Super Admin cross-farmhouse access is a separately authorised and audited operation.
- **Tenant isolation:** every farmhouse-owned record (booking, price rule, calendar block, image, customer operational link, offer, payment allocation, report row) is scoped to a farmhouse. Prevent IDOR by checking both resource ID and tenant membership.

---

## 3. Super Admin panel

Sidebar:
- **Dashboard:** overview cards; booking/revenue trends; active/inactive farmhouses; pending approvals; recent activity.
- **Farmhouses:** all; add; pending approval; categories; amenities; locations; view/edit; activate/deactivate.
- **Admin Users:** all; create; assign farmhouse(s); reset access; activate/deactivate; login/activity history.
- **Bookings:** all; pending; confirmed; rejected; cancelled; completed; detail; filters by farmhouse/date/status.
- **Customers:** all; profile; booking history; block/unblock; support history.
- **Transactions:** all; payment detail; failed/pending; refund requests; reconciliation/export.
- **Offers & Coupons:** global; farmhouse-specific; discount rules; validity; usage limits; enable/disable.
- **Subscriptions:** plans; farmhouse subscriptions; trial; renewal; expiry; grace period; payment history; suspend/reactivate.
- **Website CMS:** banners; featured farmhouses; static pages; FAQs; testimonials; SEO metadata; contact details.
- **Notifications:** SMS/OTP settings; email settings; push templates; broadcasts; delivery logs.
- **Reports & Analytics:** bookings; revenue; occupancy; farmhouse performance; cancellations; customer growth; exports.
- **Support:** customer tickets; admin tickets; assignment; status; priority; internal notes; resolution.
- **Activity & Audit Logs:** login history; admin actions; booking changes; pricing changes; refund actions; security events.
- **Settings:** general; booking rules; cancellation policy; tax/fees; payment gateway; SMS provider; email; Firebase; roles/permissions.

Key workflows:
- **Onboard farmhouse:** create farmhouse, enter location/capacity/policies, upload gallery, set initial pricing/availability, create or assign Admin, activate/publish.
- **Admin assignment:** create Admin identity, assign one or more farmhouse IDs, set access status, send secure activation link/temporary credential, require password setup.
- **Booking oversight:** search booking, inspect timeline and payment state, perform permitted support action, add reason, log actor, before/after values, timestamp.
- **Subscription:** assign plan, set billing cycle/trial, monitor renewal/expiry, notify before expiry, apply grace/suspension policy. Subscription must not silently delete bookings or customer data.
- **Global content:** draft, preview, publish. CMS changes versioned and auditable.

Refunds, booking overrides and account suspension need explicit permissions, confirmation prompts and immutable audit events.

---

## 4. Farmhouse Admin panel

Sidebar:
- **Dashboard:** today's arrivals/departures; pending requests; confirmed upcoming stays; occupancy; revenue summary; recent bookings.
- **My Farmhouse:** profile; description; address/map; contact; capacity; rooms/bathrooms; check-in/out; photos/videos; amenities; house rules.
- **Bookings:** all; new requests; confirmed; rejected; cancelled; completed; detail; customer contact; internal notes; invoice/receipt.
- **Calendar & Availability:** month/week/day calendar; date blocks; maintenance blocks; booking overlays; bulk date updates.
- **Pricing:** base price; weekday/weekend; seasonal/holiday; extra guest; add-on charges; minimum nights; effective dates.
- **Customers:** customers linked to this farmhouse; details; booking history; contact actions; private notes.
- **Payments:** transactions linked to bookings; advance/balance; offline payment record (if allowed); refund status; receipts.
- **Offers & Discounts:** farmhouse coupons; date-limited offers; usage limits; minimum booking value; enable/disable.
- **Reports & Analytics:** bookings by period; revenue; occupancy; cancellations; payment summary; export CSV/PDF.
- **Support:** raise ticket to Super Admin; view replies; attach evidence; track status.
- **Notifications:** booking alerts; upcoming check-in/out; payment alerts; preferences.
- **Settings & Profile:** admin profile; password; sessions; preferences; farmhouse booking/cancellation policy (within allowed limits).

Operating rules:
- Admin sees only assigned farmhouse(s). If multiple, show a farmhouse switcher; switching changes all dashboard, list, calendar and report scopes.
- Admin edits profile/pricing/availability only within platform guardrails. Sensitive fields (legal ownership, platform status, subscription) are Super Admin controlled.
- Confirmed bookings keep a pricing snapshot. Changing today's price must not rewrite an existing booking total.
- Admin cancellation/rejection requires a reason and triggers the configured customer notification/refund workflow.
- Calendar changes must be blocked if they overlap a confirmed booking or an active temporary checkout hold.

Admin mobile app scope (later, React Native): login/biometric unlock (optional); dashboard; booking list/detail; approve/reject; calendar; customer contact; payment status; push notifications; profile. Advanced reports and bulk pricing stay web-first in release 1.

---

## 5. Customer website

| Area | Screens / functions |
|---|---|
| Top navigation | Logo/Home; Explore Farmhouses; Locations; Offers; Help/Contact; Login/Profile |
| Home | Search bar (location, dates, guests); featured farmhouses; popular locations; offer strip; trust info; FAQs |
| Listing | Cards; filters; sorting; map/list toggle (optional); clear total/starting price; availability-aware results |
| Details | Gallery; name/location; rating/reviews; amenities; capacity; house rules; policies; map; price breakdown; date/guest selector; Book button |
| Checkout | Selected dates/guests; name/mobile/email; coupon; price breakdown; OTP; payment; confirmation |
| My Account | Profile; My Bookings; booking detail; payment/receipt; eligible cancellation; reviews; support tickets |
| Reviews | Verified-stay reviews; star rating; text; photo upload (moderated); report review |
| Offers | Available offers; terms; expiry; apply code at checkout; show discount and rejection reason |
| Support | FAQs; contact; booking-specific ticket; call/email/WhatsApp link if configured |

Experience rules:
- No sign-up before searching or viewing details.
- Remember location, dates and guests when moving listing to details and back.
- Show total payable amount and inclusions before payment. No hidden fees.
- Show availability and exact booking mode (Instant or Request) before checkout.
- Inline validation; preserve entered details if OTP/payment fails.
- Guest checkout allowed. Offer account creation after successful booking using the verified mobile number.

---

## 6. Minimum-click booking experience

Target: Home, then three main screens. OTP and payment are embedded steps inside checkout.

1. **Search (Home):** location + check-in + check-out + guests, tap Search. Validate dates/guest count; find farmhouses with availability; carry search state forward.
2. **Choose (Listing, Details):** compare cards, open one farmhouse, confirm dates/guests, tap Book. Show live availability, capacity, full price breakdown, policy, booking mode.
3. **Checkout (one page):** name + mobile + email; coupon; verify OTP; choose payment; submit. Create short-lived inventory hold; revalidate price/availability; process payment or request; show clear result.
4. **Confirmation:** booking reference and next steps. Persist state; send SMS/email/push; show receipt or payment-pending status.

Checkout layout: top = thumbnail/name, dates, nights, guests, edit link; middle = compact form (name, mobile, email, no unnecessary fields); OTP = inline 6-digit field with resend timer and change-number action (do not clear form on resend); price panel = base rate x nights, extra guest/add-ons, discount, taxes/fees, advance due now, balance due later; payment = only configured methods, return from gateway to a clear status page; CTA = "Pay & Confirm Booking" (instant) or "Send Booking Request" (payment only after approval).

Search/date UX: date-range picker with minimum-stay guidance; check-out must be after check-in; no past dates or dates outside booking horizon; show disabled/unavailable dates with reason where possible (booked, blocked, minimum stay, capacity); guest count cannot exceed max capacity unless Admin allows extra guests with a configured charge; on no results, suggest nearby locations/dates and let the customer edit the search without starting over.

Never sacrifice availability/payment correctness to reduce clicks.

---

## 7. Booking lifecycle and business rules

Do not use one generic "status" for booking and payment. Keep `booking_state` and `payment_state` as separate fields.

**Booking states**

| State | Meaning | Allowed next states |
|---|---|---|
| DRAFT / CHECKOUT | Customer filling checkout; not a booking | HOLD, EXPIRED, ABANDONED |
| HOLD | Inventory temporarily reserved for a short configured TTL | PENDING_PAYMENT, REQUESTED, CONFIRMED, EXPIRED, FAILED |
| PENDING_PAYMENT | Payment initiated; final gateway result not verified | CONFIRMED, PAYMENT_FAILED, EXPIRED, REFUND_REVIEW |
| REQUESTED | Request-to-Book submitted; Admin decision needed | APPROVED, REJECTED, CANCELLED |
| CONFIRMED | Accepted; inventory reserved | CHECKED_IN, CANCELLED |
| REJECTED | Admin declined | CLOSED, or REFUND_PENDING if money collected |
| CHECKED_IN | Guest arrived | COMPLETED, DISPUTED |
| COMPLETED | Stay ended | REVIEW_ELIGIBLE, CLOSED |
| CANCELLED | Cancelled under policy | REFUND_PENDING, REFUNDED, CLOSED |
| EXPIRED / FAILED | Hold or payment attempt ended without valid booking | New checkout attempt |

**Payment states:** NOT_STARTED, INITIATED, AUTHORIZED (gateway authorised; capture may be pending), CAPTURED / PAID (server-verified success), FAILED (gateway confirms), PARTIALLY_PAID (advance received, balance remains), REFUND_PENDING, PARTIALLY_REFUNDED / REFUNDED (verified from gateway), UNKNOWN / RECONCILIATION_REQUIRED (browser timed out or webhook missing; assume neither success nor failure).

**Critical rules**
- **Availability is authoritative on the server.** Listing results are a snapshot; recheck during checkout and immediately before confirming.
- **Prevent double booking.** DB transaction and unique/locking strategy over farmhouse + inventory date range. Two simultaneous customers must not both confirm overlapping inventory.
- **Temporary hold.** Short-lived hold (e.g. 8–10 minutes, configurable) before payment. Expire automatically if payment not completed. TTL is a business decision.
- **Payment confirmation.** Never trust the browser return URL alone. Verify server-to-server and process signed webhooks. Webhook handling is idempotent; duplicate/out-of-order events must not duplicate bookings or refunds.
- **Price snapshot.** Store line items, taxes, discounts, fees, currency and total at booking time.
- **Cancellation/refund.** Calculate eligibility from the policy snapshot saved on the booking. Record who cancelled, reason, time, amount, gateway refund reference.
- **Request-to-Book.** Recommended for release 1: request submitted without capture; Admin approves; customer gets a time-limited payment link.
- **Check-in/out.** Only authorised Admin can mark checked-in/completed, with timestamp and actor.

---

## 8. Permission matrix

Legend: F = full control in permitted scope; M = manage; V = view; O = own records only; — = no access; C = configure global settings.

| Feature / data | Super Admin | Farmhouse Admin | Customer |
|---|---|---|---|
| Farmhouse create/delete/activate | F | — | — |
| Farmhouse profile edit | F | M (assigned only) | V (public fields) |
| Admin account creation/assignment | F | — | — |
| All bookings | F | — | — |
| Assigned farmhouse bookings | F | M | — |
| Own booking | V (oversight) | normally no | O |
| Availability/calendar | F | M (assigned only) | V/check only |
| Pricing rules | F | M (assigned only) | V/quote only |
| Customer directory | F | M (assigned only) | — |
| Own profile/customer data | V (support) | V if linked to own booking | M |
| Payments/transactions | F (platform-wide) | V/M limited to assigned booking records | O |
| Refund initiation | F (permission + audit) | Request only / policy-based if enabled | Request cancellation/refund |
| Global offers/coupons | F | V/apply only | Apply eligible coupon |
| Farmhouse-specific offers | F | M (assigned only) | View/apply eligible |
| Website CMS/global settings | C | — | — |
| SMS/OTP/payment provider config | C | — | — |
| Reports | F (global) | M/V (assigned only) | Own booking history |
| Support tickets | F (all queues) | M own tickets | M own tickets |
| Activity logs | F | V own actions (limited) | — |
| Subscription management | F | View plan status only if enabled | — |

Enforce in the backend service layer and data-access layer. UI route guards are convenience only. Every Admin record access validates assigned farmhouse membership; every customer booking/payment/review/support request validates ownership.

---

## 9. Data model and API boundaries

Use UUID/ULID public identifiers where appropriate; still enforce authorisation regardless.

| Domain | Tables / entities | Notes |
|---|---|---|
| Identity | users, roles, permissions, user_role, admin_farmhouse_assignments, customer_profiles, sessions | One user may be Admin assigned to one or more farmhouses. Customer identity may be the same user account |
| Farmhouse | farmhouses, farmhouse_media, amenities, farmhouse_amenities, farmhouse_policies, locations | Farmhouse is the tenant boundary. Public visibility separate from operational active status |
| Inventory | availability_rules, date_blocks, inventory_holds, calendar_events | Holds expire; blocks must not overlap confirmed bookings. Consider per-night inventory rows for single-unit farmhouse |
| Pricing | price_rules, seasonal_prices, add_ons, tax_rules, coupon_rules | Persist booking price snapshot in booking_items / booking_price_breakdown |
| Booking | bookings, booking_guests, booking_status_history, booking_notes, cancellation_records | Store farmhouse_id, customer_id, date range, guest count, status, source, policy snapshot, reference number |
| Payment | payment_orders, payment_transactions, payment_webhook_events, refunds, payment_allocations | Keep booking and payment status separate. Unique gateway event ID for dedupe |
| Engagement | reviews, review_media, notifications, notification_templates, support_tickets, support_messages | Only verified completed bookings may create reviews |
| SaaS ops | subscription_plans, farmhouse_subscriptions, invoices, audit_logs, cms_pages, banners | Subscription state must not erase operational data |

**REST API groups**
- `/api/v1/auth`: login, OTP request/verify, refresh, logout, password reset, session revoke.
- `/api/v1/public`: farmhouse search/list/detail, public amenities, public content, coupon validation, availability quote.
- `/api/v1/customer`: profile, own bookings, checkout, cancellation request, own payments, reviews, support.
- `/api/v1/admin`: dashboard, assigned farmhouse, bookings, calendar, pricing, customers, payments, reports, support.
- `/api/v1/superadmin`: farmhouse CRUD, admin assignment, all bookings/customers/transactions, subscriptions, CMS, global settings, logs.
- `/api/v1/webhooks`: payment gateway callbacks; signature verification; deduplication; async processing.

**API requirements**
- Pagination, filtering, sorting on all large lists.
- Server-side validation, consistent error codes/messages; never expose stack traces or secrets.
- Request correlation IDs and audit IDs.
- Idempotency/business keys for checkout creation and state-changing actions where retries are possible.
- Webhook endpoint verifies provider signature against the raw request body, stores event durably, deduplicates, then processes asynchronously.
- Explicit response fields: `booking_state`, `payment_state`, `amount_due_now`, `amount_due_later`, `expires_at`.

---

## 10. Failure points and recovery

| Failure point | Possible cause | Expected safe behaviour |
|---|---|---|
| Search | Bad location, invalid dates, no inventory, slow API | Inline validation; no-result state; retry; preserve filters |
| Availability quote | Calendar changed after listing; stale cache | Recheck from DB; show unavailable dates and alternates; never accept stale availability |
| Capacity | Guests exceed max; child/adult rule unclear | Validate server-side; explain limit; never silently reduce guest count |
| Pricing | Weekend/season overlap; coupon expired; price changed | Deterministic priority; return revised quote; full breakdown before payment |
| Checkout form | Missing/invalid phone/email; refresh/back | Field-level errors; preserve values; avoid duplicate checkout records |
| OTP send | SMS timeout, DND/route delay, rate limit | Resend countdown; cap attempts; change number; no confirmed booking |
| OTP verify | Wrong/expired/replayed code; brute force | Reject safely; limit attempts; invalidate after success/expiry; log abuse |
| Inventory hold | Two customers race; hold service down | Atomic transaction/locking; only one hold succeeds; other sees dates unavailable |
| Payment initiation | Gateway unavailable; order creation timeout | Recoverable pending state; safe retry; no duplicate orders |
| Payment result | Browser closes; redirect lost; webhook delayed | Show "Checking payment"; query gateway server-side; never label paid from client redirect |
| Duplicate webhook | Provider retries same event | Dedupe event ID and fulfilment; process once |
| Out-of-order webhook | Failed arrives after captured | Apply valid transitions; captured must not be downgraded to failed |
| Payment ok, booking update fails | DB outage/transaction failure | Persist webhook inbox; retry worker; reconcile; alert ops |
| Payment failure | Insufficient funds / UPI cancelled | Release hold after safe expiry; allow retry with same intent if still available |
| Admin approval | Admin misses request; request expires | Define response SLA/expiry; notify Admin; auto-expire and release inventory |
| Admin rejects | Money already captured | Policy-driven refund workflow; refund stays pending until gateway confirms |
| Cancellation | Customer cancels near cutoff; concurrent admin action | Lock booking row; evaluate saved policy; only one terminal transition wins |
| Refund | Gateway timeout/rejected | Mark pending/failed, retry/reconcile; never mark refunded until verified |
| Notification | SMS/email/push provider down | Booking still succeeds; queue retry; show in-app status |
| Admin calendar edit | Admin blocks confirmed/held date | Reject conflict; show conflicting booking/hold; never silently cancel |
| Mobile network loss | Admin taps confirm twice | Idempotent action; show current server state on reconnect |
| Subscription expiry | Expires during active bookings | Apply grace/read-only/new-booking policy; never erase confirmed bookings or payment history |

**Operational recovery:** scheduled job to expire holds and abandoned checkouts; webhook inbox + retry worker + dead-letter queue/failed-event dashboard; payment reconciliation job; notification outbox with retry count and delivery status; admin support screen showing booking timeline without payment secrets; alerts for payment mismatch, double-booking prevention conflicts, webhook backlog, repeated OTP failures.

---

## 11. QA test cases and release gates

| ID | Scenario | Expected |
|---|---|---|
| AUTH-01 | Customer searches without login | Public search works |
| AUTH-02 | Admin calls another farmhouse's booking API by changing ID | 403/404, no leakage |
| AUTH-03 | Customer requests another customer's booking | Denied, no private fields |
| AUTH-04 | Disabled Admin uses old token | Session revoked, denied |
| AUTH-05 | User hits ungranted permission endpoint | Denied by default |
| FARM-01 | Super Admin creates valid farmhouse and Admin | Created, assigned, activation sent |
| FARM-02 | Duplicate/invalid farmhouse data | Validation blocks per uniqueness rules |
| FARM-03 | Admin edits assigned farmhouse profile | Allowed only for permitted fields |
| FARM-04 | Admin edits unassigned farmhouse | Denied |
| SEARCH-01 | Valid location/dates/guests | Only matching public, active, available farmhouses |
| SEARCH-02 | Past check-in | Validation error, no side effect |
| SEARCH-03 | Check-out <= check-in | Validation error |
| SEARCH-04 | Guests exceed capacity | No bookable quote, clear message |
| SEARCH-05 | None available | Helpful empty state, filters retained |
| AVAIL-01 | One-night stay inclusive/exclusive | Correct night consumed |
| AVAIL-02 | Two customers, same farmhouse/dates, simultaneously | Only one hold/confirmation succeeds |
| AVAIL-03 | Block overlapping confirmed booking | Rejected, conflict shown |
| AVAIL-04 | Expired hold | Available again only after expiry job safely releases it |
| AVAIL-05 | Booked farmhouse in results | Shown greyed out with Booked badge |
| AVAIL-06 | Nearby-date suggestion | Correct, respects minimum stay and capacity |
| AVAIL-07 | Stale suggestion at checkout | Rejected, fresh quote shown |
| PRICE-01 | Weekday vs weekend | Correct nightly rate |
| PRICE-02 | Seasonal and weekend overlap | Configured precedence applied deterministically |
| PRICE-03 | Admin changes price after quote | Checkout re-quotes, shows new amount before payment |
| PRICE-04 | Coupon expired/over limit/not applicable | Rejected with reason |
| PRICE-05 | Price changes after confirmation | Existing snapshot unchanged |
| OTP-01 | Correct OTP in validity | Mobile verified |
| OTP-02 | Wrong/expired OTP | Rejected, no booking |
| OTP-03 | Repeated resend | Rate-limited, countdown shown |
| OTP-04 | SMS provider timeout | Recoverable, no duplicate booking |
| PAY-01 | Success and verified webhook | Captured, booking transitions per mode |
| PAY-02 | Customer closes browser after paying | Reconciliation/webhook still updates booking |
| PAY-03 | Payment fails | No confirmed booking; retry or release hold |
| PAY-04 | Duplicate webhook | Processed once |
| PAY-05 | Failed then captured out of order | Final state captured/paid after verification |
| PAY-06 | Invalid webhook signature | Rejected, not trusted |
| PAY-07 | Captured but DB update fails | Retry/reconciliation completes, no lost payment |
| PAY-08 | Double-click Pay/Submit | Single booking intent/payment order |
| BOOK-01 | Instant booking success | Reference shown, notifications queued |
| BOOK-02 | Request-to-Book submitted | REQUESTED, Admin alerted, inventory policy applied |
| BOOK-03 | Admin approves/rejects | Valid transition only, customer notified |
| BOOK-04 | Reject after payment collected | Refund workflow starts, not falsely marked refunded |
| BOOK-05 | Cancel within/outside policy window | Fee/refund from saved policy |
| BOOK-06 | Admin and customer cancel simultaneously | One valid transition wins, audit consistent |
| BOOK-07 | Check-in then check-out | Valid sequence only, timestamps and actor recorded |
| BOOK-08 | Review without completed stay | Rejected |
| NOTIF-01 | SMS down after booking success | Booking stays successful, retry async |
| NOTIF-02 | Push token changes | Old token retired, new device receives notifications |
| REPORT-01 | Admin exports bookings | Only assigned farmhouse rows |
| REPORT-02 | Super Admin report totals | Reconcile to booking/payment records |
| SEC-01 | SQL injection/XSS in search, notes, reviews | Safely handled/escaped |
| SEC-02 | Rate limit OTP/login/search abuse | Throttling and audit signals work |
| SEC-03 | Direct file URL from another farmhouse | Denied for private files |
| MOB-01 | Admin loses network while confirming | No duplicate action, authoritative state refreshed |
| MOB-02 | Push tapped after booking cancelled | App opens current state, not stale actionable data |

**Release acceptance gates**
- No overlapping confirmed bookings or active holds for the same single-unit farmhouse inventory.
- No Admin can read/modify an unassigned farmhouse's records via UI, API, export, cache or file URL.
- No booking is marked paid/confirmed solely because the browser says payment succeeded.
- Every booking and payment state change has an auditable timeline.
- Customer can complete the standard booking without an account and without re-entering search details.
- Failed OTP/payment/notification operations do not lose booking context or create duplicate charges/bookings.

---

## 12. Security, reliability and non-functional requirements

**Security:** HTTPS everywhere; secure HttpOnly SameSite cookies or carefully managed tokens; rotate/revoke sessions on password reset and account disable; modern adaptive password hash; OTP hashed at rest where feasible, short-lived, single-use, rate-limited; server-side validation, parameterised DB access, output encoding, CSRF protection where cookie auth is used, secure upload validation and malware scanning where appropriate; gateway secrets, SMS keys and signing secrets in server-side secret storage only; mask phone/email and redact OTP, card, bank and secrets in logs; least privilege for DB users, workers, support operators and Admins.

**Reliability and performance:** paginated and indexed search (location, public status, capacity, availability); transactional consistency for availability and booking writes (cached availability is advisory only); queues for SMS/email/push, webhooks, report exports; DB and media backups with tested restore (RPO/RTO to be defined); monitoring for API latency/error rate, DB saturation, queue backlog, payment mismatches, failed scheduled jobs; current major Chrome/Safari/Edge on mobile and desktop.

**Accessibility and usability:** keyboard-operable forms, visible focus, labelled controls, readable validation messages; date picker works on touch and keyboard; plain-language booking/payment errors, never raw provider codes; confirm destructive admin actions with summary and reason field.

---

## 13. Delivery phases and decisions to confirm

| Phase | Deliverables | Exit criteria |
|---|---|---|
| 0. Product decisions | Booking mode, payment policy, cancellation/refund, capacity, taxes/fees, subscription rules, customer identity | Signed-off business rules |
| 1. Foundation | Schema/ERD, auth, roles/permissions, tenant isolation, audit logs, file storage | Automated permission tests pass; Admin cannot cross tenant boundary |
| 2. Super Admin | Farmhouse CRUD, admin assignment, CMS/global settings, overview, subscriptions/support foundations | Can onboard a farmhouse and provision its Admin |
| 3. Admin operations | Profile, calendar, pricing, bookings, customers, payments view, reports, support | Admin operates assigned farmhouse end to end |
| 4. Customer website | Search, details, quote, checkout, OTP, payment, booking status, account, reviews/support | Customer completes booking and all failure/retry paths work |
| 5. Admin mobile apps | Login, dashboard, booking actions, calendar, notifications, customer/payment details | Parity for core Admin tasks; offline/retry tested |
| 6. Hardening and launch | Load/concurrency/security tests, payment reconciliation, backups, monitoring, UAT, store release | Release gates and runbooks approved |

**Decision required (all configurable):**

| Decision | Recommended starting point |
|---|---|
| Booking mode | Farmhouse-wise: Instant or Request-to-Book; decide default for new farmhouses |
| Payment timing | Instant: full/advance before confirmation. Request: approve first, then payment link with expiry |
| Advance payment | Configurable fixed amount or percentage; store balance due and due date |
| Cancellation/refund | Cutoff windows, fees, no-show rule, refund SLA, who approves exceptions |
| Inventory model | One farmhouse = one bookable unit per night; model units separately if multiple villas |
| Guest capacity | Adults/children/infants; whether extra guests are ever allowed |
| Pricing/tax | Per night vs per day, taxes, cleaning/service fees, add-ons, seasonal precedence, rounding |
| Admin staffing | Release 1: one or more Admin accounts per farmhouse; staff sub-roles phase 2 |
| Subscription | Mandatory before listing? Behaviour for new bookings on expiry? Grace period |
| Customer login | Guest checkout plus optional account after booking; mobile OTP required |
| Notifications | Which events use SMS, email, push, WhatsApp (WhatsApp is separate, not OTP) |
| Business timezone | Store UTC; display and calculate booking dates in farmhouse local timezone |
| Nearby-date suggestions | Search window (default 3 days either side), same vs shorter stay, sort order |

First coding task: ER diagram and state-transition diagram for Booking + Payment + Inventory Hold.

---

## 14. References

- OWASP Authorization Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- OWASP Multi-Tenant Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html
- Razorpay Webhooks: https://razorpay.com/docs/webhooks/
- Razorpay Payment Webhooks: https://razorpay.com/docs/webhooks/payments/

Principle: make the booking journey short for customers, but make the backend strict. Availability, price, permission and payment are revalidated on the server at the moment they matter.

---

## 15. Smart search: availability-aware results and nearby-date suggestions

**Behaviour**
- Customer enters location, check-in, check-out, guests. Results show **every** active, public farmhouse in that location, not only available ones.
- Available farmhouses are listed first, fully clickable, with an "Available for your dates" badge.
- Unavailable farmhouses are shown greyed out with a "Booked" badge (reason where known: booked, blocked, minimum stay, capacity).
- For each unavailable farmhouse, search the days around the requested dates and show **one best suggestion**, e.g. "Free if you arrive 1 day later: 11 Dec to 13 Dec, 2 nights". A "Switch to these dates" action updates the search and opens that farmhouse with a fresh quote.
- If nothing suitable exists in the window, show "No free dates within N days".

**Rules**
- Calculate on the server from per-night inventory. Never from cached data.
- Respect minimum stay, capacity, booking horizon, date blocks and active holds.
- Prefer the same number of nights as searched. A shorter stay may be offered only if clearly labelled (e.g. "1 of your 2 nights free"). Make this configurable.
- At most one suggestion per farmhouse. Suggestions are advisory: availability is rechecked at quote, at checkout and before confirming (AVAIL-07).
- Search window (default 3 days either side) is configurable in Super Admin settings.
- Sort order (configurable, recommended): available first (relevance or price), then unavailable with suggestions, then unavailable without.
- Keep it efficient: one indexed inventory query per search, not one query per farmhouse; paginate results.
- Response fields per farmhouse should include: `availability_status` (AVAILABLE | UNAVAILABLE), `unavailable_reason`, and optional `suggestion { check_in, check_out, nights, shift_days }`.
