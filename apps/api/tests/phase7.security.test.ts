import {
  BookingMode,
  BookingState,
  ErrorCode,
  PaymentState,
  PriceRuleType,
  RoleName,
} from '@romeo/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/lib/password.js';
import { prisma } from '../src/lib/prisma.js';
import { resetAllRateLimitersForTest } from '../src/middleware/rateLimit.js';
import { MockSmsAdapter, setSmsProvider, type SmsProvider } from '../src/providers/sms.js';
import { resetOtpStoresForTest } from '../src/services/auth.service.js';

const app = createApp();

describe('Romeo Farmstay - Phase 7 Security Audit, IDOR Matrix & Hardening', () => {
  const suffix = `p7sec_${Date.now().toString(36)}`;

  let superAdminId = '';
  let adminAId = '';
  let adminBId = '';
  let customer1Id = '';
  let customer2Id = '';

  let adminAToken = '';
  let adminBToken = '';
  let adminARefresh = '';
  let customer1Token = '';
  let customer2Token = '';

  let fhAId = '';
  let fhBId = '';
  let ruleBId = '';
  let blockBId = '';
  let bookingBId = '';
  let bookingBRef = '';

  beforeAll(async () => {
    await prisma.$connect();
    await resetAllRateLimitersForTest();
    resetOtpStoresForTest();

    const [superRole, fhRole, custRole] = await Promise.all([
      prisma.role.findFirstOrThrow({ where: { name: RoleName.SUPER_ADMIN, farmhouseId: null } }),
      prisma.role.findFirstOrThrow({ where: { name: RoleName.FARMHOUSE_ADMIN, farmhouseId: null } }),
      prisma.role.findFirstOrThrow({ where: { name: RoleName.CUSTOMER, farmhouseId: null } }),
    ]);

    const passwordHash = await hashPassword('StrongPass@123');

    const [sa, aA, aB, c1, c2] = await Promise.all([
      prisma.user.create({
        data: {
          email: `sa.${suffix}@test.local`,
          passwordHash,
          fullName: 'P7 Super Admin',
          isActive: true,
          userRoles: { create: { roleId: superRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: `admina.${suffix}@test.local`,
          passwordHash,
          fullName: 'P7 Admin A',
          isActive: true,
          userRoles: { create: { roleId: fhRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: `adminb.${suffix}@test.local`,
          passwordHash,
          fullName: 'P7 Admin B',
          isActive: true,
          userRoles: { create: { roleId: fhRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          phone: `+9198000${Math.floor(10000 + Math.random() * 89999)}`,
          fullName: 'P7 Customer 1',
          isActive: true,
          userRoles: { create: { roleId: custRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          phone: `+9198111${Math.floor(10000 + Math.random() * 89999)}`,
          fullName: 'P7 Customer 2',
          isActive: true,
          userRoles: { create: { roleId: custRole.id } },
        },
      }),
    ]);

    superAdminId = sa.id;
    adminAId = aA.id;
    adminBId = aB.id;
    customer1Id = c1.id;
    customer2Id = c2.id;

    const [fhA, fhB] = await Promise.all([
      prisma.farmhouse.create({
        data: {
          name: `P7 Farmhouse A ${suffix}`,
          slug: `p7-fh-a-${suffix}`,
          city: 'Lonavala',
          state: 'Maharashtra',
          timezone: 'Asia/Kolkata',
          bookingMode: BookingMode.INSTANT,
          maxGuests: 8,
          minNights: 1,
          maxNights: 14,
          bookingHorizonDays: 180,
          isActive: true,
          isPublished: true,
        },
      }),
      prisma.farmhouse.create({
        data: {
          name: `P7 Farmhouse B ${suffix}`,
          slug: `p7-fh-b-${suffix}`,
          city: 'Karjat',
          state: 'Maharashtra',
          timezone: 'Asia/Kolkata',
          bookingMode: BookingMode.REQUEST_TO_BOOK,
          maxGuests: 10,
          minNights: 1,
          maxNights: 14,
          bookingHorizonDays: 180,
          isActive: true,
          isPublished: true,
        },
      }),
    ]);

    fhAId = fhA.id;
    fhBId = fhB.id;

    await prisma.priceRule.createMany({
      data: [
        {
          farmhouseId: fhAId,
          ruleType: PriceRuleType.BASE,
          name: 'Base A',
          amountPaise: 600000,
          priority: 1,
          isActive: true,
        },
        {
          farmhouseId: fhBId,
          ruleType: PriceRuleType.BASE,
          name: 'Base B',
          amountPaise: 800000,
          priority: 1,
          isActive: true,
        },
      ],
    });

    await prisma.adminFarmhouseAssignment.createMany({
      data: [
        { userId: adminAId, farmhouseId: fhAId, assignedBy: superAdminId, isActive: true },
        { userId: adminBId, farmhouseId: fhBId, assignedBy: superAdminId, isActive: true },
      ],
    });

    const ruleB = await prisma.priceRule.create({
      data: {
        farmhouseId: fhBId,
        ruleType: PriceRuleType.SEASONAL,
        name: 'Summer Peak',
        amountPaise: 950000,
        priority: 20,
        isActive: true,
      },
    });
    ruleBId = ruleB.id;

    const blockB = await prisma.dateBlock.create({
      data: {
        farmhouseId: fhBId,
        checkIn: new Date('2027-08-10T00:00:00.000Z'),
        checkOut: new Date('2027-08-12T00:00:00.000Z'),
        reason: 'Maintenance',
        createdBy: adminBId,
      },
    });
    blockBId = blockB.id;

    bookingBRef = `RF-P7-${suffix.slice(-6).toUpperCase()}`;
    const bookingB = await prisma.booking.create({
      data: {
        referenceCode: bookingBRef,
        farmhouseId: fhBId,
        customerId: customer1Id,
        checkIn: new Date('2027-09-01T00:00:00.000Z'),
        checkOut: new Date('2027-09-03T00:00:00.000Z'),
        guestCount: 4,
        bookingState: BookingState.REQUESTED,
        paymentState: PaymentState.PAID,
        totalPaise: 1792000,
        amountDueNow: 1792000,
        priceSnapshot: { nights: 2 },
        policySnapshot: { freeCancellationHoursBeforeCheckIn: 48 },
      },
    });
    bookingBId = bookingB.id;

    const loginA = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: `admina.${suffix}@test.local`, password: 'StrongPass@123' });
    adminAToken = (loginA.body as { data: { accessToken: string; refreshToken: string } }).data
      .accessToken;
    adminARefresh = (loginA.body as { data: { accessToken: string; refreshToken: string } }).data
      .refreshToken;

    const loginB = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: `adminb.${suffix}@test.local`, password: 'StrongPass@123' });
    adminBToken = (loginB.body as { data: { accessToken: string } }).data.accessToken;

    let capturedOtp = '';
    const spySms: SmsProvider = {
      sendOtp(_phone, otp) {
        capturedOtp = otp;
        return Promise.resolve({ provider: 'mock', messageId: 'p7', accepted: true });
      },
    };
    setSmsProvider(spySms);

    await request(app).post('/api/v1/auth/otp/request').send({ phone: c1.phone });
    const otpVer1 = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: c1.phone, otp: capturedOtp });
    customer1Token = (otpVer1.body as { data: { accessToken: string } }).data.accessToken;

    await request(app).post('/api/v1/auth/otp/request').send({ phone: c2.phone });
    const otpVer2 = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: c2.phone, otp: capturedOtp });
    customer2Token = (otpVer2.body as { data: { accessToken: string } }).data.accessToken;
    setSmsProvider(new MockSmsAdapter());
  });

  afterAll(async () => {
    if (adminAId || adminBId) {
      await prisma.deviceToken.deleteMany({
        where: { userId: { in: [adminAId, adminBId].filter(Boolean) } },
      });
    }
    if (bookingBId) await prisma.booking.deleteMany({ where: { id: bookingBId } });
    if (blockBId) await prisma.dateBlock.deleteMany({ where: { id: blockBId } });
    if (fhAId || fhBId) {
      const fhIds = [fhAId, fhBId].filter(Boolean);
      await prisma.priceRule.deleteMany({ where: { farmhouseId: { in: fhIds } } });
      await prisma.adminFarmhouseAssignment.deleteMany({ where: { farmhouseId: { in: fhIds } } });
      await prisma.farmhouse.deleteMany({ where: { id: { in: fhIds } } });
    }
    const userIds = [superAdminId, adminAId, adminBId, customer1Id, customer2Id].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.$disconnect();
  });

  it('IDOR Matrix: Admin A cannot read or mutate any Farmhouse B admin route', async () => {
    const cases: Array<{
      method: 'get' | 'post' | 'patch' | 'delete';
      path: string;
      body?: Record<string, unknown>;
    }> = [
      { method: 'get', path: `/api/v1/admin/farmhouses/${fhBId}` },
      { method: 'patch', path: `/api/v1/admin/farmhouses/${fhBId}`, body: { name: 'Hacked' } },
      { method: 'get', path: `/api/v1/admin/farmhouses/${fhBId}/media` },
      { method: 'get', path: `/api/v1/admin/bookings/${bookingBId}` },
      { method: 'get', path: `/api/v1/admin/farmhouses/${fhBId}/calendar?from=2027-08-01&to=2027-08-30` },
      { method: 'get', path: `/api/v1/admin/farmhouses/${fhBId}/price-rules` },
      {
        method: 'post',
        path: `/api/v1/admin/farmhouses/${fhBId}/price-rules`,
        body: { ruleType: 'SEASONAL', name: 'Hack', amountPaise: 10000, priority: 10 },
      },
      {
        method: 'patch',
        path: `/api/v1/admin/farmhouses/${fhBId}/price-rules/${ruleBId}`,
        body: { amountPaise: 10000 },
      },
      { method: 'delete', path: `/api/v1/admin/farmhouses/${fhBId}/price-rules/${ruleBId}` },
      { method: 'get', path: `/api/v1/admin/farmhouses/${fhBId}/date-blocks` },
      {
        method: 'post',
        path: `/api/v1/admin/farmhouses/${fhBId}/date-blocks`,
        body: { checkIn: '2027-10-01', checkOut: '2027-10-03', reason: 'Hack' },
      },
      { method: 'delete', path: `/api/v1/admin/farmhouses/${fhBId}/date-blocks/${blockBId}` },
      { method: 'get', path: `/api/v1/admin/farmhouses/${fhBId}/booking-settings` },
      {
        method: 'patch',
        path: `/api/v1/admin/farmhouses/${fhBId}/booking-settings`,
        body: { minNights: 5 },
      },
      { method: 'post', path: `/api/v1/admin/bookings/${bookingBId}/approve`, body: {} },
      {
        method: 'post',
        path: `/api/v1/admin/bookings/${bookingBId}/reject`,
        body: { reason: 'Unauthorized reject' },
      },
      {
        method: 'post',
        path: `/api/v1/admin/bookings/${bookingBId}/cancel`,
        body: { reason: 'Unauthorized cancel' },
      },
      { method: 'post', path: `/api/v1/admin/bookings/${bookingBId}/check-in`, body: {} },
      { method: 'post', path: `/api/v1/admin/bookings/${bookingBId}/check-out`, body: {} },
      {
        method: 'post',
        path: `/api/v1/admin/bookings/${bookingBId}/offline-payment`,
        body: { amountPaise: 100000, mode: 'CASH', reference: 'HACK' },
      },
      {
        method: 'post',
        path: `/api/v1/admin/bookings/${bookingBId}/refund-request`,
        body: { amountPaise: 50000, reason: 'Unauthorized refund' },
      },
      { method: 'get', path: `/api/v1/admin/dashboard?farmhouseId=${fhBId}` },
    ];

    for (const c of cases) {
      const req = request(app)
        [c.method](c.path)
        .set('Authorization', `Bearer ${adminAToken}`);
      const res = c.body ? await req.send(c.body) : await req;
      expect([403, 404], `Expected 403/404 for ${c.method.toUpperCase()} ${c.path}`).toContain(
        res.status
      );
    }
  });

  it('IDOR Matrix: Customer 2 cannot view or cancel Customer 1 booking, and Admin A cannot access /superadmin', async () => {
    const r1 = await request(app)
      .get(`/api/v1/customer/bookings/${bookingBId}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect([403, 404]).toContain(r1.status);

    const r2 = await request(app)
      .get(`/api/v1/customer/bookings/${bookingBRef}/status`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect([403, 404]).toContain(r2.status);

    const r3 = await request(app)
      .post(`/api/v1/customer/bookings/${bookingBId}/cancel`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ reason: 'Not mine' });
    expect([403, 404]).toContain(r3.status);

    const rOwn = await request(app)
      .get(`/api/v1/customer/bookings/${bookingBId}`)
      .set('Authorization', `Bearer ${customer1Token}`);
    expect(rOwn.status).toBe(200);

    const rSuper = await request(app)
      .get('/api/v1/superadmin/farmhouses')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(rSuper.status).toBe(403);
  });

  it('Prevents cross-user active device token hijacking', async () => {
    const token = `ExponentPushToken[p7_${suffix}]`;
    const regA = await request(app)
      .post('/api/v1/admin/device-tokens')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ token, platform: 'ANDROID', deviceId: 'device-a-1' });
    expect(regA.status).toBe(201);

    const regB = await request(app)
      .post('/api/v1/admin/device-tokens')
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ token, platform: 'ANDROID', deviceId: 'device-b-1' });
    expect(regB.status).toBe(409);
  });

  it('SEC-01/SEC-02: Enforces strong password policy, refresh token reuse revocation, and login lockout', async () => {
    const weakRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ currentPassword: 'StrongPass@123', newPassword: 'weakpassword' });
    expect(weakRes.status).toBe(400);

    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: adminARefresh });
    expect(refresh1.status).toBe(200);

    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: adminARefresh });
    expect(reuseRes.status).toBe(401);
    expect((reuseRes.body as { error: { code: string } }).error.code).toBe(ErrorCode.SESSION_REVOKED);

    const afterRevoke = await request(app)
      .get('/api/v1/admin/farmhouses')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(afterRevoke.status).toBe(401);

    const targetEmail = `adminb.${suffix}@test.local`;
    for (let i = 0; i < 10; i++) {
      const failRes = await request(app)
        .post('/api/v1/auth/admin/login')
        .send({ email: targetEmail, password: 'WrongPassword@1' });
      expect(failRes.status).toBe(401);
    }
    const lockedRes = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: targetEmail, password: 'WrongPassword@1' });
    expect(lockedRes.status).toBe(429);
    expect((lockedRes.body as { error: { code: string } }).error.code).toBe(ErrorCode.RATE_LIMITED);
  });

  it('SEC-03: Handles SQLi search inputs safely and returns security/health/correlation headers', async () => {
    const sqliRes = await request(app)
      .get('/api/v1/public/search')
      .set('x-correlation-id', 'corr-p7-sqli-test')
      .query({
        location: "' OR 1=1; DROP TABLE bookings;--",
        check_in: '2027-11-01',
        check_out: '2027-11-03',
        guests: '2',
      });

    expect(sqliRes.status).toBe(200);
    expect(sqliRes.headers['x-correlation-id']).toBe('corr-p7-sqli-test');
    expect(sqliRes.headers['x-content-type-options']).toBe('nosniff');
    expect(sqliRes.headers['content-security-policy']).toContain("default-src 'none'");

    const health = await request(app).get('/api/v1/health/ready');
    expect([200, 503]).toContain(health.status);
    expect((health.body as { checks: { database: string } }).checks.database).toBe('up');

    const metrics = await request(app).get('/api/v1/health/metrics');
    expect(metrics.status).toBe(200);
    expect((metrics.body as { totalRequests: number }).totalRequests).toBeGreaterThan(0);
  });
});
