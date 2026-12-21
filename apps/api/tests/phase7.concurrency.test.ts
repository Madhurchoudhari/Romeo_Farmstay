import crypto from 'node:crypto';
import { BookingMode, BookingState, PaymentState, PriceRuleType, RoleName } from '@romeo/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/lib/password.js';
import { prisma } from '../src/lib/prisma.js';
import { resetAllRateLimitersForTest } from '../src/middleware/rateLimit.js';
import { MockRazorpayAdapter, setPaymentGateway } from '../src/providers/razorpay.js';
import { MockSmsAdapter, setSmsProvider, type SmsProvider } from '../src/providers/sms.js';
import { resetOtpStoresForTest } from '../src/services/auth.service.js';
import { WebhookService } from '../src/services/webhook.service.js';

const app = createApp();

function signWebhook(body: string, secret = 'test_webhook_secret'): string {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

describe('Romeo Farmstay - Phase 7 Concurrency, Race Conditions & Timezone Boundaries', () => {
  const suffix = `p7conc_${Date.now().toString(36)}`;
  const mockGateway = new MockRazorpayAdapter();

  let superAdminId = '';
  let adminId = '';
  let customerId = '';
  let adminToken = '';
  let customerToken = '';
  let farmhouseId = '';

  beforeAll(async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret';
    setPaymentGateway(mockGateway);
    await prisma.$connect();
    await resetAllRateLimitersForTest();
    resetOtpStoresForTest();

    const [superRole, fhRole, custRole] = await Promise.all([
      prisma.role.findFirstOrThrow({ where: { name: RoleName.SUPER_ADMIN, farmhouseId: null } }),
      prisma.role.findFirstOrThrow({ where: { name: RoleName.FARMHOUSE_ADMIN, farmhouseId: null } }),
      prisma.role.findFirstOrThrow({ where: { name: RoleName.CUSTOMER, farmhouseId: null } }),
    ]);

    const passwordHash = await hashPassword('StrongPass@123');
    const [sa, adm, cust] = await Promise.all([
      prisma.user.create({
        data: {
          email: `sa.${suffix}@test.local`,
          passwordHash,
          fullName: 'P7 Conc SA',
          isActive: true,
          userRoles: { create: { roleId: superRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: `adm.${suffix}@test.local`,
          passwordHash,
          fullName: 'P7 Conc Admin',
          isActive: true,
          userRoles: { create: { roleId: fhRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          phone: `+9198222${Math.floor(10000 + Math.random() * 89999)}`,
          fullName: 'P7 Conc Customer',
          isActive: true,
          userRoles: { create: { roleId: custRole.id } },
        },
      }),
    ]);

    superAdminId = sa.id;
    adminId = adm.id;
    customerId = cust.id;

    const fh = await prisma.farmhouse.create({
      data: {
        name: `P7 Concurrency Villa ${suffix}`,
        slug: `p7-conc-${suffix}`,
        city: 'Alibaug',
        state: 'Maharashtra',
        timezone: 'Asia/Kolkata',
        bookingMode: BookingMode.INSTANT,
        maxGuests: 10,
        minNights: 1,
        maxNights: 14,
        bookingHorizonDays: 730,
        isActive: true,
        isPublished: true,
      },
    });
    farmhouseId = fh.id;

    await prisma.priceRule.create({
      data: {
        farmhouseId,
        ruleType: PriceRuleType.BASE,
        name: 'Base',
        amountPaise: 1000000,
        priority: 1,
        isActive: true,
      },
    });

    await prisma.adminFarmhouseAssignment.create({
      data: { userId: adminId, farmhouseId, assignedBy: superAdminId, isActive: true },
    });

    const loginAdm = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: `adm.${suffix}@test.local`, password: 'StrongPass@123' });
    adminToken = (loginAdm.body as { data: { accessToken: string } }).data.accessToken;

    let capturedOtp = '';
    const spySms: SmsProvider = {
      sendOtp(_phone, otp) {
        capturedOtp = otp;
        return Promise.resolve({ provider: 'mock', messageId: 'p7c', accepted: true });
      },
    };
    setSmsProvider(spySms);

    await request(app).post('/api/v1/auth/otp/request').send({ phone: cust.phone });
    const otpVer = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: cust.phone, otp: capturedOtp });
    customerToken = (otpVer.body as { data: { accessToken: string } }).data.accessToken;
    setSmsProvider(new MockSmsAdapter());
  });

  afterAll(async () => {
    setSmsProvider(new MockSmsAdapter());
    if (farmhouseId) {
      await prisma.notificationOutbox.deleteMany({ where: { booking: { farmhouseId } } });
      await prisma.refund.deleteMany({ where: { booking: { farmhouseId } } });
      await prisma.paymentTransaction.deleteMany({ where: { booking: { farmhouseId } } });
      await prisma.paymentOrder.deleteMany({ where: { booking: { farmhouseId } } });
      await prisma.inventoryHold.deleteMany({ where: { farmhouseId } });
      await prisma.dateBlock.deleteMany({ where: { farmhouseId } });
      await prisma.booking.deleteMany({ where: { farmhouseId } });
      await prisma.priceRule.deleteMany({ where: { farmhouseId } });
      await prisma.adminFarmhouseAssignment.deleteMany({ where: { farmhouseId } });
      await prisma.farmhouse.deleteMany({ where: { id: farmhouseId } });
    }
    const userIds = [superAdminId, adminId, customerId].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
  });

  it('10 simultaneous hold requests on identical dates produce strictly 1 winner and 0 overlaps', async () => {
    const checkIn = '2027-12-10';
    const checkOut = '2027-12-12';

    const requests = Array.from({ length: 10 }, (_, idx) =>
      request(app)
        .post('/api/v1/customer/holds')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          farmhouseId,
          checkIn,
          checkOut,
          guestCount: 2,
          idempotencyKey: `conc10-${suffix}-${idx}`,
        })
    );

    const responses = await Promise.all(requests);
    const created = responses.filter((r) => r.status === 201);
    const rejected = responses.filter((r) => r.status === 409 || r.status === 500);

    expect(created).toHaveLength(1);
    expect(rejected.length).toBe(9);

    const activeHolds = await prisma.inventoryHold.count({
      where: {
        farmhouseId,
        status: 'ACTIVE',
        checkIn: new Date(`${checkIn}T00:00:00.000Z`),
      },
    });
    expect(activeHolds).toBe(1);
  });

  it('Concurrent admin date-block vs customer hold never both succeed on overlapping dates', async () => {
    const [holdRes, blockRes] = await Promise.all([
      request(app)
        .post('/api/v1/customer/holds')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          farmhouseId,
          checkIn: '2028-01-15',
          checkOut: '2028-01-17',
          guestCount: 2,
          idempotencyKey: `blk-hold-${suffix}`,
        }),
      request(app)
        .post(`/api/v1/admin/farmhouses/${farmhouseId}/date-blocks`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          startDate: '2028-01-15',
          endDate: '2028-01-17',
          reason: 'Owner stay',
        }),
    ]);

    const holdWon = holdRes.status === 201;
    const blockWon = blockRes.status === 201;
    expect(holdWon && blockWon).toBe(false);
    expect(holdWon || blockWon).toBe(true);
  });

  it('Parallel duplicate Razorpay webhooks and concurrent admin+customer cancel stay consistent', async () => {
    const holdRes = await request(app)
      .post('/api/v1/customer/holds')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        farmhouseId,
        checkIn: '2028-02-01',
        checkOut: '2028-02-03',
        guestCount: 2,
        idempotencyKey: `wh-hold-${suffix}`,
      });
    expect(holdRes.status).toBe(201);
    const holdId = (holdRes.body as { data: { id: string } }).data.id;

    const checkoutRes = await request(app)
      .post('/api/v1/customer/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        holdId,
        name: 'Concurrency Guest',
        email: 'conc@test.local',
        phone: '+919822212345',
        idempotencyKey: `wh-chk-${suffix}`,
      });
    expect(checkoutRes.status).toBe(201);
    const checkoutData = (
      checkoutRes.body as {
        data: {
          bookingId: string;
          razorpayOrder: { id: string };
          amount_due_now: number;
        };
      }
    ).data;

    const payloadObj = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_${suffix}`,
            order_id: checkoutData.razorpayOrder.id,
            amount: checkoutData.amount_due_now,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const sig = signWebhook(rawBody);

    const whResults = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post('/api/v1/webhooks/razorpay')
          .set('Content-Type', 'application/json')
          .set('x-razorpay-signature', sig)
          .set('x-razorpay-event-id', `evt_${suffix}`)
          .send(rawBody)
      )
    );
    expect(whResults.every((r) => r.status === 200)).toBe(true);
    const firstEventId = (whResults[0]?.body as { data: { eventId: string } }).data.eventId;
    await WebhookService.processWebhookEvent(firstEventId);

    const confirmed = await prisma.booking.findUniqueOrThrow({
      where: { id: checkoutData.bookingId },
    });
    expect(confirmed.bookingState).toBe(BookingState.CONFIRMED);
    expect(confirmed.paymentState).toBe(PaymentState.CAPTURED);

    const [custCancel, admCancel] = await Promise.all([
      request(app)
        .post(`/api/v1/customer/bookings/${checkoutData.bookingId}/cancel`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ reason: 'Customer cancel' }),
      request(app)
        .post(`/api/v1/admin/bookings/${checkoutData.bookingId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Admin cancel' }),
    ]);

    expect([custCancel.status, admCancel.status].some((s) => s === 200)).toBe(true);
    const afterCancel = await prisma.booking.findUniqueOrThrow({
      where: { id: checkoutData.bookingId },
    });
    expect([BookingState.CANCELLED, BookingState.REFUND_PENDING]).toContain(
      afterCancel.bookingState
    );
  });

  it('Handles leap-day (2028-02-29) and Asia/Kolkata date boundaries accurately', async () => {
    const quoteRes = await request(app)
      .get(`/api/v1/public/farmhouses/${farmhouseId}/quote`)
      .query({ check_in: '2028-02-29', check_out: '2028-03-01', guests: '2' });

    expect(quoteRes.status).toBe(200);
    const data = (
      quoteRes.body as { data: { availability_status: string; quote: { nights: number } } }
    ).data;
    expect(data.availability_status).toBe('AVAILABLE');
    expect(data.quote.nights).toBe(1);
  });
});
