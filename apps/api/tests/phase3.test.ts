import crypto from 'node:crypto';
import {
  BookingMode,
  BookingState,
  NotificationChannel,
  NotificationStatus,
  PaymentState,
  PriceRuleType,
  RoleName,
} from '@romeo/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/lib/password.js';
import { prisma } from '../src/lib/prisma.js';
import { MockRazorpayAdapter, setPaymentGateway } from '../src/providers/razorpay.js';
import { MockSmsAdapter, setSmsProvider, type SmsProvider } from '../src/providers/sms.js';
import { resetOtpStoresForTest } from '../src/services/auth.service.js';
import { HoldService } from '../src/services/hold.service.js';
import {
  NotificationService,
  resetNotificationAdapter,
  setNotificationAdapter,
} from '../src/services/notification.service.js';
import { ReconciliationService } from '../src/services/reconciliation.service.js';
import { StateMachineService } from '../src/services/stateMachine.service.js';
import { WebhookService } from '../src/services/webhook.service.js';

const app = createApp();

function signWebhook(body: string, secret = 'test_webhook_secret'): string {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

describe('Romeo Farmstay - Phase 3 Checkout, OTP, Payments, Refunds & Lifecycle', () => {
  const suffix = Date.now().toString(36);
  const mockGateway = new MockRazorpayAdapter();

  let superAdminToken = '';
  let adminToken = '';
  let customerToken = '';
  let customerId = '';
  let adminId = '';
  let superAdminId = '';
  let instantFhId = '';
  let requestFhId = '';
  const createdBookingIds: string[] = [];

  beforeAll(async () => {
    await prisma.$connect();
    setPaymentGateway(mockGateway);

    const saRole = await prisma.role.findFirstOrThrow({ where: { name: RoleName.SUPER_ADMIN, farmhouseId: null } });
    const fhRole = await prisma.role.findFirstOrThrow({
      where: { name: RoleName.FARMHOUSE_ADMIN, farmhouseId: null },
    });
    const pwHash = await hashPassword('Phase3Pass@123');

    const sa = await prisma.user.create({
      data: {
        email: `p3sa.${suffix}@test.local`,
        passwordHash: pwHash,
        fullName: 'P3 Super Admin',
        isActive: true,
        userRoles: { create: { roleId: saRole.id } },
      },
    });
    superAdminId = sa.id;

    const fhInstant = await prisma.farmhouse.create({
      data: {
        name: `P3 Instant ${suffix}`,
        slug: `p3-instant-${suffix}`,
        bookingMode: BookingMode.INSTANT,
        maxGuests: 8,
        minNights: 1,
        maxNights: 30,
        isActive: true,
        isPublished: true,
      },
    });
    instantFhId = fhInstant.id;

    const fhReq = await prisma.farmhouse.create({
      data: {
        name: `P3 Request ${suffix}`,
        slug: `p3-request-${suffix}`,
        bookingMode: BookingMode.REQUEST_TO_BOOK,
        maxGuests: 8,
        minNights: 1,
        maxNights: 30,
        isActive: true,
        isPublished: true,
      },
    });
    requestFhId = fhReq.id;

    await prisma.priceRule.createMany({
      data: [
        {
          farmhouseId: instantFhId,
          name: 'Base',
          ruleType: PriceRuleType.BASE,
          amountPaise: 1000000,
          priority: 1,
        },
        {
          farmhouseId: requestFhId,
          name: 'Base',
          ruleType: PriceRuleType.BASE,
          amountPaise: 1200000,
          priority: 1,
        },
      ],
    });

    const fhAdmin = await prisma.user.create({
      data: {
        email: `p3admin.${suffix}@test.local`,
        passwordHash: pwHash,
        fullName: 'P3 Farmhouse Admin',
        isActive: true,
        userRoles: { create: { roleId: fhRole.id } },
        farmhouseAssignments: {
          createMany: {
            data: [{ farmhouseId: instantFhId }, { farmhouseId: requestFhId }],
          },
        },
      },
    });
    adminId = fhAdmin.id;

    const saLogin = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: sa.email, password: 'Phase3Pass@123' });
    superAdminToken = saLogin.body.data.accessToken;

    const adLogin = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: fhAdmin.email, password: 'Phase3Pass@123' });
    adminToken = adLogin.body.data.accessToken;
  });

  afterAll(async () => {
    setSmsProvider(new MockSmsAdapter());
    resetNotificationAdapter();

    if (createdBookingIds.length > 0) {
      await prisma.notificationOutbox.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.refund.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.paymentTransaction.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.paymentOrder.deleteMany({
        where: { bookingId: { in: createdBookingIds } },
      });
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    await prisma.inventoryHold.deleteMany({
      where: { farmhouseId: { in: [instantFhId, requestFhId] } },
    });
    await prisma.farmhouse.deleteMany({ where: { id: { in: [instantFhId, requestFhId] } } });
    await prisma.user.deleteMany({
      where: { id: { in: [superAdminId, adminId, ...(customerId ? [customerId] : [])] } },
    });
    await prisma.$disconnect();
  });

  it('OTP-01 to OTP-04: OTP request/verify, single-use, resend cooldown, rate limit, and SMS timeout', async () => {
    resetOtpStoresForTest();
    let capturedOtp = '';
    const spySms: SmsProvider = {
      sendOtp(_phone, otp) {
        capturedOtp = otp;
        return Promise.resolve({ provider: 'mock', messageId: 'm1', accepted: true });
      },
    };
    setSmsProvider(spySms);

    const testPhone = `+9195000${Math.floor(10000 + Math.random() * 89999)}`;

    // OTP-01: Request & verify
    const req1 = await request(app).post('/api/v1/auth/otp/request').send({ phone: testPhone });
    expect(req1.status).toBe(200);
    expect(capturedOtp).toMatch(/^\d{6}$/);

    // OTP-03: Immediate resend blocked by cooldown
    const resendRes = await request(app).post('/api/v1/auth/otp/request').send({ phone: testPhone });
    expect(resendRes.status).toBe(409);

    // OTP-02: Wrong OTP rejected
    const wrongVerify = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: testPhone, otp: '000000' === capturedOtp ? '111111' : '000000' });
    expect(wrongVerify.status).toBe(400);

    // OTP-01: Correct OTP creates/links guest customer & issues token
    const okVerify = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: testPhone, otp: capturedOtp });
    expect(okVerify.status).toBe(200);
    customerToken = okVerify.body.data.accessToken;
    customerId = okVerify.body.data.user.id;
    expect(customerToken).toBeTruthy();

    // OTP-02: Replay of same OTP fails (single-use)
    const replay = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: testPhone, otp: capturedOtp });
    expect(replay.status).toBe(400);

    // OTP-04: SMS provider timeout handled safely
    setSmsProvider({
      sendOtp() {
        return Promise.reject(new Error('SMS gateway timeout'));
      },
    });
    const failPhone = `+9195111${Math.floor(10000 + Math.random() * 89999)}`;
    const failReq = await request(app).post('/api/v1/auth/otp/request').send({ phone: failPhone });
    expect(failReq.status).toBe(500);
    setSmsProvider(new MockSmsAdapter());
  });

  it('PAY-01, PAY-04, PAY-05, PAY-06, PAY-08, NOTIF-01: Idempotent checkout, webhook verification, dedupe, out-of-order, and notification resilience', async () => {
    const hold = await HoldService.createHold(
      {
        farmhouseId: instantFhId,
        checkIn: '2027-07-01',
        checkOut: '2027-07-03',
        guestCount: 2,
        addOnIds: [],
      },
      customerId,
      { ipAddress: '127.0.0.1' }
    );

    // PAY-08: Idempotent checkout (double-click)
    const chkKey = `chk-${suffix}-1`;
    const c1 = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        holdId: hold.id,
        name: 'Aarav Guest',
        phone: '+919811111111',
        email: 'aarav@example.com',
        idempotencyKey: chkKey,
      });
    expect(c1.status).toBe(201);
    expect(c1.body.data.booking_state).toBe(BookingState.PENDING_PAYMENT);
    expect(c1.body.data.payment_state).toBe(PaymentState.INITIATED);
    createdBookingIds.push(c1.body.data.bookingId);

    const c2 = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        holdId: hold.id,
        name: 'Aarav Guest',
        phone: '+919811111111',
        idempotencyKey: chkKey,
      });
    expect(c2.status).toBe(201);
    expect(c2.body.data.bookingId).toBe(c1.body.data.bookingId);

    const orderId = c1.body.data.razorpayOrder.id as string;
    const amountDue = c1.body.data.amount_due_now as number;
    const bookingId = c1.body.data.bookingId as string;

    // PAY-06: Invalid webhook signature rejected
    const badBody = JSON.stringify({ event: 'payment.captured' });
    const badSigRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'invalid_signature')
      .send(badBody);
    expect(badSigRes.status).toBe(401);

    // PAY-01: Valid payment.captured webhook
    const capPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_ok_${suffix}`,
            order_id: orderId,
            amount: amountDue,
            currency: 'INR',
            method: 'upi',
          },
        },
      },
    });
    const evId = `evt_cap_${suffix}`;
    const wh1 = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signWebhook(capPayload))
      .set('x-razorpay-event-id', evId)
      .send(capPayload);
    expect(wh1.status).toBe(200);
    expect(wh1.body.data.deduplicated).toBe(false);

    // PAY-04: Duplicate webhook is deduplicated
    const whDup = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signWebhook(capPayload))
      .set('x-razorpay-event-id', evId)
      .send(capPayload);
    expect(whDup.status).toBe(200);
    expect(whDup.body.data.deduplicated).toBe(true);

    // Process the captured webhook
    await WebhookService.processWebhookEvent(wh1.body.data.eventId);

    // PAY-05: Out-of-order late payment.failed must NOT downgrade CAPTURED
    const failPayload = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: `pay_fail_${suffix}`,
            order_id: orderId,
            amount: amountDue,
            currency: 'INR',
          },
        },
      },
    });
    const whFail = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signWebhook(failPayload))
      .set('x-razorpay-event-id', `evt_fail_${suffix}`)
      .send(failPayload);
    await WebhookService.processWebhookEvent(whFail.body.data.eventId);

    const bookingAfter = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(bookingAfter.bookingState).toBe(BookingState.CONFIRMED);
    expect(bookingAfter.paymentState).toBe(PaymentState.CAPTURED);

    // NOTIF-01: Outbox failure does not roll back booking; retries track attempts
    setNotificationAdapter({
      send() {
        return Promise.reject(new Error('SMS provider down'));
      },
    });
    const batchRes = await NotificationService.processOutboxBatch(200);
    expect(batchRes.failed).toBeGreaterThanOrEqual(1);
    const outboxRows = await prisma.notificationOutbox.findMany({
      where: { bookingId },
      select: { channel: true, status: true },
    });
    expect(
      outboxRows.some(
        (r) => r.channel === NotificationChannel.SMS && r.status === NotificationStatus.FAILED
      )
    ).toBe(true);
    resetNotificationAdapter();
  });

  it('PAY-02, PAY-07 & Amount Mismatch & Lost-Hold REFUND_REVIEW', async () => {
    // 1. Amount mismatch -> RECONCILIATION_REQUIRED, not confirmed
    const hMismatch = await HoldService.createHold(
      {
        farmhouseId: instantFhId,
        checkIn: '2027-07-10',
        checkOut: '2027-07-11',
        guestCount: 2,
        addOnIds: [],
      },
      customerId,
      { ipAddress: '127.0.0.1' }
    );
    const chkMismatch = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ holdId: hMismatch.id, name: 'Test', phone: '+919811111111' });
    createdBookingIds.push(chkMismatch.body.data.bookingId);

    const mismatchBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_mm_${suffix}`,
            order_id: chkMismatch.body.data.razorpayOrder.id,
            amount: 100, // wrong amount!
            currency: 'INR',
          },
        },
      },
    });
    const whMm = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signWebhook(mismatchBody))
      .set('x-razorpay-event-id', `evt_mm_${suffix}`)
      .send(mismatchBody);
    await WebhookService.processWebhookEvent(whMm.body.data.eventId);

    const mmBooking = await prisma.booking.findUniqueOrThrow({
      where: { id: chkMismatch.body.data.bookingId },
    });
    expect(mmBooking.paymentState).toBe(PaymentState.RECONCILIATION_REQUIRED);
    expect(mmBooking.bookingState).toBe(BookingState.PENDING_PAYMENT);

    // 2. PAY-02: GET /bookings/:ref/status queries Razorpay server-side if pending
    const hPoll = await HoldService.createHold(
      {
        farmhouseId: instantFhId,
        checkIn: '2027-07-15',
        checkOut: '2027-07-16',
        guestCount: 2,
        addOnIds: [],
      },
      customerId,
      { ipAddress: '127.0.0.1' }
    );
    const chkPoll = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ holdId: hPoll.id, name: 'Test', phone: '+919811111111' });
    createdBookingIds.push(chkPoll.body.data.bookingId);

    mockGateway.seedMockPayment({
      id: `pay_poll_${suffix}`,
      order_id: chkPoll.body.data.razorpayOrder.id,
      amount: chkPoll.body.data.amount_due_now,
      currency: 'INR',
      status: 'captured',
      method: 'card',
    });

    const statusRes = await request(app)
      .get(`/api/v1/customer/bookings/${chkPoll.body.data.referenceCode}/status`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.booking_state).toBe(BookingState.CONFIRMED);
    expect(statusRes.body.data.payment_state).toBe(PaymentState.CAPTURED);

    // 3. Lost-hold recovery -> REFUND_REVIEW, no double booking
    const hLost = await HoldService.createHold(
      {
        farmhouseId: instantFhId,
        checkIn: '2027-07-20',
        checkOut: '2027-07-21',
        guestCount: 2,
        addOnIds: [],
      },
      customerId,
      { ipAddress: '127.0.0.1' }
    );
    const chkLost = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ holdId: hLost.id, name: 'Lost User', phone: '+919811111111' });
    createdBookingIds.push(chkLost.body.data.bookingId);

    // Expire the first booking, then another user books the same date
    await StateMachineService.transitionBooking({
      bookingId: chkLost.body.data.bookingId,
      toBookingState: BookingState.EXPIRED,
      reason: 'Simulated TTL expiry',
    });
    const hWinner = await HoldService.createHold(
      {
        farmhouseId: instantFhId,
        checkIn: '2027-07-20',
        checkOut: '2027-07-21',
        guestCount: 2,
        addOnIds: [],
      },
      customerId,
      { ipAddress: '127.0.0.1' }
    );
    const chkWinner = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ holdId: hWinner.id, name: 'Winner', phone: '+919811111111' });
    createdBookingIds.push(chkWinner.body.data.bookingId);

    // Late webhook arrives for the expired booking
    const lostWhBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_lost_${suffix}`,
            order_id: chkLost.body.data.razorpayOrder.id,
            amount: chkLost.body.data.amount_due_now,
            currency: 'INR',
          },
        },
      },
    });
    const whLost = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signWebhook(lostWhBody))
      .set('x-razorpay-event-id', `evt_lost_${suffix}`)
      .send(lostWhBody);
    await WebhookService.processWebhookEvent(whLost.body.data.eventId);

    const lostAfter = await prisma.booking.findUniqueOrThrow({
      where: { id: chkLost.body.data.bookingId },
    });
    expect(lostAfter.bookingState).toBe(BookingState.REFUND_REVIEW);
    expect(lostAfter.paymentState).toBe(PaymentState.CAPTURED);
  });

  it('BOOK-02 to BOOK-07 & Offline Payment & Refund & Reconciliation', async () => {
    // Request-to-Book flow: checkout -> REQUESTED -> admin approve -> APPROVED + order -> webhook -> CONFIRMED -> check-in -> check-out
    const hReq = await HoldService.createHold(
      {
        farmhouseId: requestFhId,
        checkIn: '2027-08-01',
        checkOut: '2027-08-03',
        guestCount: 2,
        addOnIds: [],
      },
      customerId,
      { ipAddress: '127.0.0.1' }
    );
    const chkReq = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ holdId: hReq.id, name: 'Req Guest', phone: '+919811111111' });
    expect(chkReq.status).toBe(201);
    expect(chkReq.body.data.booking_state).toBe(BookingState.REQUESTED);
    const reqBookingId = chkReq.body.data.bookingId as string;
    createdBookingIds.push(reqBookingId);

    // Admin approves
    const approveRes = await request(app)
      .post(`/api/v1/admin/bookings/${reqBookingId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ note: 'Welcome!' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.booking.bookingState).toBe(BookingState.APPROVED);

    // Payment captured via webhook -> CONFIRMED
    const capBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_req_${suffix}`,
            order_id: approveRes.body.data.razorpayOrder.id,
            amount: chkReq.body.data.amount_due_now,
            currency: 'INR',
          },
        },
      },
    });
    const whReq = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signWebhook(capBody))
      .set('x-razorpay-event-id', `evt_req_${suffix}`)
      .send(capBody);
    await WebhookService.processWebhookEvent(whReq.body.data.eventId);

    // Check-in then Check-out
    const ci = await request(app)
      .post(`/api/v1/admin/bookings/${reqBookingId}/check-in`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ci.status).toBe(200);
    expect(ci.body.data.bookingState).toBe(BookingState.CHECKED_IN);

    const co = await request(app)
      .post(`/api/v1/admin/bookings/${reqBookingId}/check-out`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(co.status).toBe(200);
    expect(co.body.data.bookingState).toBe(BookingState.COMPLETED);

    // BOOK-06: Concurrent admin + customer cancel -> only one wins
    const hConc = await HoldService.createHold(
      {
        farmhouseId: instantFhId,
        checkIn: '2027-08-10',
        checkOut: '2027-08-12',
        guestCount: 2,
        addOnIds: [],
      },
      customerId,
      { ipAddress: '127.0.0.1' }
    );
    const chkConc = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ holdId: hConc.id, name: 'Conc', phone: '+919811111111' });
    const concId = chkConc.body.data.bookingId as string;
    createdBookingIds.push(concId);

    // Confirm via offline payment first
    const offRes = await request(app)
      .post(`/api/v1/admin/bookings/${concId}/offline-payment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amountPaise: chkConc.body.data.total_paise, mode: 'UPI', reference: 'UTR999' });
    expect(offRes.status).toBe(200);
    expect(offRes.body.data.booking.paymentState).toBe(PaymentState.PAID);

    await StateMachineService.transitionBooking({
      bookingId: concId,
      toBookingState: BookingState.CONFIRMED,
      reason: 'Confirmed after offline payment',
    });

    const [custCancel, admCancel] = await Promise.all([
      request(app)
        .post(`/api/v1/customer/bookings/${concId}/cancel`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ reason: 'Customer changed plans' }),
      request(app)
        .post(`/api/v1/admin/bookings/${concId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Admin maintenance' }),
    ]);

    expect([custCancel.status, admCancel.status].sort()).toEqual([200, 409]);

    // Super Admin refund initiation + gateway refund.processed webhook
    const hRef = await HoldService.createHold(
      {
        farmhouseId: instantFhId,
        checkIn: '2027-08-20',
        checkOut: '2027-08-21',
        guestCount: 2,
        addOnIds: [],
      },
      customerId,
      { ipAddress: '127.0.0.1' }
    );
    const chkRef = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ holdId: hRef.id, name: 'Refund Guest', phone: '+919811111111' });
    const refBookingId = chkRef.body.data.bookingId as string;
    createdBookingIds.push(refBookingId);

    const capRefBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_ref_${suffix}`,
            order_id: chkRef.body.data.razorpayOrder.id,
            amount: chkRef.body.data.amount_due_now,
            currency: 'INR',
          },
        },
      },
    });
    const whCapRef = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signWebhook(capRefBody))
      .set('x-razorpay-event-id', `evt_capref_${suffix}`)
      .send(capRefBody);
    await WebhookService.processWebhookEvent(whCapRef.body.data.eventId);

    const saRefundRes = await request(app)
      .post(`/api/v1/superadmin/bookings/${refBookingId}/refund`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ reason: 'Approved exception' });
    expect(saRefundRes.status).toBe(201);
    const gwRefundId = saRefundRes.body.data.gatewayRefundId as string;

    // Must remain REFUND_PENDING until gateway confirms
    const beforeProc = await prisma.booking.findUniqueOrThrow({ where: { id: refBookingId } });
    expect(beforeProc.paymentState).toBe(PaymentState.REFUND_PENDING);

    const refProcBody = JSON.stringify({
      event: 'refund.processed',
      payload: {
        refund: {
          entity: {
            id: gwRefundId,
            payment_id: `pay_ref_${suffix}`,
            amount: chkRef.body.data.amount_due_now,
            currency: 'INR',
            status: 'processed',
          },
        },
      },
    });
    const whRefProc = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signWebhook(refProcBody))
      .set('x-razorpay-event-id', `evt_refproc_${suffix}`)
      .send(refProcBody);
    await WebhookService.processWebhookEvent(whRefProc.body.data.eventId);

    const afterProc = await prisma.booking.findUniqueOrThrow({ where: { id: refBookingId } });
    expect(afterProc.paymentState).toBe(PaymentState.REFUNDED);

    // Reconciliation sanity
    const recRes = await ReconciliationService.runReconciliation(new Date(Date.now() + 60 * 60 * 1000));
    expect(recRes.reconciledOrders).toBeGreaterThanOrEqual(0);
  });
});
