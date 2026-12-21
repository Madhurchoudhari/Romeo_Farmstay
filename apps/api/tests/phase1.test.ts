import { BookingState, ErrorCode, PaymentState, RoleName } from '@romeo/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/lib/password.js';
import { prisma } from '../src/lib/prisma.js';
import { BookingService } from '../src/services/booking.service.js';

const app = createApp();

describe('Romeo Farmstay - Phase 1 Foundation & Security Gates', () => {
  let superAdminToken = '';
  let adminAToken = '';
  let adminBToken = '';
  let customer1Token = '';
  let customer2Token = '';

  let farmhouseAId = '';
  let farmhouseBId = '';
  let adminAId = '';
  let adminBId = '';
  let customer1Id = '';
  let customer2Id = '';
  let bookingAId = '';
  let bookingBId = '';

  const testSuffix = Date.now().toString(36);

  beforeAll(async () => {
    await prisma.$connect();

    // Ensure roles & permissions exist (idempotent)
    const superAdminRole = await prisma.role.findFirstOrThrow({
      where: { name: RoleName.SUPER_ADMIN, farmhouseId: null },
    });
    const fhAdminRole = await prisma.role.findFirstOrThrow({
      where: { name: RoleName.FARMHOUSE_ADMIN, farmhouseId: null },
    });
    const customerRole = await prisma.role.findFirstOrThrow({
      where: { name: RoleName.CUSTOMER, farmhouseId: null },
    });

    const passwordHash = await hashPassword('TestPass@123');

    const superAdmin = await prisma.user.create({
      data: {
        email: `super.${testSuffix}@test.local`,
        passwordHash,
        fullName: 'Test Super Admin',
        isActive: true,
        userRoles: { create: { roleId: superAdminRole.id } },
      },
    });

    const fhA = await prisma.farmhouse.create({
      data: {
        name: `Test Farmhouse A ${testSuffix}`,
        slug: `test-fh-a-${testSuffix}`,
        maxGuests: 10,
        isActive: true,
        isPublished: true,
      },
    });
    farmhouseAId = fhA.id;

    const fhB = await prisma.farmhouse.create({
      data: {
        name: `Test Farmhouse B ${testSuffix}`,
        slug: `test-fh-b-${testSuffix}`,
        maxGuests: 12,
        isActive: true,
        isPublished: true,
      },
    });
    farmhouseBId = fhB.id;

    // Private media on Farmhouse B
    await prisma.farmhouseMedia.create({
      data: {
        farmhouseId: farmhouseBId,
        url: 'https://private.example.local/fh-b-deed.pdf',
        mediaType: 'DOCUMENT',
        isPrivate: true,
      },
    });

    const adminA = await prisma.user.create({
      data: {
        email: `admina.${testSuffix}@test.local`,
        passwordHash,
        fullName: 'Test Admin A',
        isActive: true,
        userRoles: { create: { roleId: fhAdminRole.id } },
        farmhouseAssignments: {
          create: { farmhouseId: farmhouseAId, assignedBy: superAdmin.id, isActive: true },
        },
      },
    });
    adminAId = adminA.id;

    const adminB = await prisma.user.create({
      data: {
        email: `adminb.${testSuffix}@test.local`,
        passwordHash,
        fullName: 'Test Admin B',
        isActive: true,
        userRoles: { create: { roleId: fhAdminRole.id } },
        farmhouseAssignments: {
          create: { farmhouseId: farmhouseBId, assignedBy: superAdmin.id, isActive: true },
        },
      },
    });
    adminBId = adminB.id;

    const c1 = await prisma.user.create({
      data: {
        phone: `+9197000${Math.floor(10000 + Math.random() * 89999)}`,
        fullName: 'Test Customer 1',
        isActive: true,
        userRoles: { create: { roleId: customerRole.id } },
      },
    });
    customer1Id = c1.id;

    const c2 = await prisma.user.create({
      data: {
        phone: `+9197001${Math.floor(10000 + Math.random() * 89999)}`,
        fullName: 'Test Customer 2',
        isActive: true,
        userRoles: { create: { roleId: customerRole.id } },
      },
    });
    customer2Id = c2.id;

    const bA = await prisma.booking.create({
      data: {
        referenceCode: `RF-TEST-A-${testSuffix}`,
        farmhouseId: farmhouseAId,
        customerId: customer1Id,
        checkIn: new Date('2027-01-10T00:00:00.000Z'),
        checkOut: new Date('2027-01-12T00:00:00.000Z'),
        guestCount: 4,
        bookingState: BookingState.CONFIRMED,
        paymentState: PaymentState.PAID,
        totalPaise: 2000000,
        amountDueNow: 2000000,
        priceSnapshot: { nights: 2 },
        policySnapshot: { freeCancellationHoursBeforeCheckIn: 48 },
      },
    });
    bookingAId = bA.id;

    const bB = await prisma.booking.create({
      data: {
        referenceCode: `RF-TEST-B-${testSuffix}`,
        farmhouseId: farmhouseBId,
        customerId: customer2Id,
        checkIn: new Date('2027-01-15T00:00:00.000Z'),
        checkOut: new Date('2027-01-17T00:00:00.000Z'),
        guestCount: 6,
        bookingState: BookingState.CONFIRMED,
        paymentState: PaymentState.PAID,
        totalPaise: 3000000,
        amountDueNow: 3000000,
        priceSnapshot: { nights: 2 },
        policySnapshot: { freeCancellationHoursBeforeCheckIn: 48 },
      },
    });
    bookingBId = bB.id;

    // Login Super Admin, Admin A, Admin B
    const saLogin = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: superAdmin.email, password: 'TestPass@123' });
    superAdminToken = saLogin.body.data.accessToken;

    const aLogin = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: adminA.email, password: 'TestPass@123' });
    adminAToken = aLogin.body.data.accessToken;

    const bLogin = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: adminB.email, password: 'TestPass@123' });
    adminBToken = bLogin.body.data.accessToken;

    // Issue customer sessions via OTP mock flow
    const otpReq1 = await request(app).post('/api/v1/auth/otp/request').send({ phone: c1.phone });
    expect(otpReq1.status).toBe(200);

    // For customer tokens in tests, create a direct session or verify via AuthService
    const { signAccessToken } = await import('../src/lib/jwt.js');
    const { hashToken } = await import('../src/lib/jwt.js');
    const s1 = await prisma.session.create({
      data: {
        userId: customer1Id,
        refreshTokenHash: hashToken(`refresh-c1-${testSuffix}`),
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    customer1Token = signAccessToken({
      sub: customer1Id,
      sessionId: s1.id,
      roles: [RoleName.CUSTOMER],
    });

    const s2 = await prisma.session.create({
      data: {
        userId: customer2Id,
        refreshTokenHash: hashToken(`refresh-c2-${testSuffix}`),
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    customer2Token = signAccessToken({
      sub: customer2Id,
      sessionId: s2.id,
      roles: [RoleName.CUSTOMER],
    });
  });

  afterAll(async () => {
    // Cleanup test records in dependency order
    await prisma.booking.deleteMany({
      where: { id: { in: [bookingAId, bookingBId] } },
    });
    await prisma.inventoryHold.deleteMany({
      where: { farmhouseId: { in: [farmhouseAId, farmhouseBId] } },
    });
    await prisma.farmhouse.deleteMany({
      where: { id: { in: [farmhouseAId, farmhouseBId] } },
    });
    await prisma.user.deleteMany({
      where: {
        email: { contains: testSuffix },
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [customer1Id, customer2Id] } },
    });
    await prisma.$disconnect();
  });

  it('AUTH-02 / FARM-04 / SEC-03: Admin of Farmhouse A gets 403 on Farmhouse B bookings, profile, and files', async () => {
    // 1. Farmhouse B profile read
    const profileRes = await request(app)
      .get(`/api/v1/admin/farmhouses/${farmhouseBId}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(profileRes.status).toBe(403);
    expect(profileRes.body.error.code).toBe(ErrorCode.FORBIDDEN);
    expect(profileRes.headers['x-correlation-id']).toBeTruthy();

    // 2. Farmhouse B profile update
    const patchRes = await request(app)
      .patch(`/api/v1/admin/farmhouses/${farmhouseBId}`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ name: 'Hijacked Name' });
    expect(patchRes.status).toBe(403);

    // 3. Farmhouse B bookings list (attempting to pass farmhouseId query param of B)
    const listRes = await request(app)
      .get(`/api/v1/admin/bookings?farmhouseId=${farmhouseBId}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(listRes.status).toBe(403);

    // 4. Farmhouse B specific booking detail
    const bookingRes = await request(app)
      .get(`/api/v1/admin/bookings/${bookingBId}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(bookingRes.status).toBe(403);

    // 5. Farmhouse B private media/files
    const mediaRes = await request(app)
      .get(`/api/v1/admin/farmhouses/${farmhouseBId}/media`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(mediaRes.status).toBe(403);

    // Verify Admin A CAN access Farmhouse A's own booking & profile
    const ownBookings = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(ownBookings.status).toBe(200);
    expect(ownBookings.body.data).toHaveLength(1);
    expect(ownBookings.body.data[0].id).toBe(bookingAId);
  });

  it('AUTH-03: Customer cannot read another customer booking', async () => {
    // Customer 1 tries to read Customer 2's booking
    const forbiddenRes = await request(app)
      .get(`/api/v1/customer/bookings/${bookingBId}`)
      .set('Authorization', `Bearer ${customer1Token}`);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe(ErrorCode.FORBIDDEN);

    // Customer 1 CAN read their own booking
    const ownRes = await request(app)
      .get(`/api/v1/customer/bookings/${bookingAId}`)
      .set('Authorization', `Bearer ${customer1Token}`);
    expect(ownRes.status).toBe(200);
    expect(ownRes.body.data.id).toBe(bookingAId);

    // Customer 2 CAN read their own booking
    const c2Res = await request(app)
      .get(`/api/v1/customer/bookings/${bookingBId}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(c2Res.status).toBe(200);
  });

  it('AUTH-04: Disabled admin old token is immediately rejected', async () => {
    // Confirm Admin B token works before disabling
    const beforeRes = await request(app)
      .get('/api/v1/admin/farmhouses')
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(beforeRes.status).toBe(200);

    // Super Admin disables Admin B
    const disableRes = await request(app)
      .patch(`/api/v1/superadmin/admins/${adminBId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: false, reason: 'Staff offboarded' });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.isActive).toBe(false);

    // Admin B's previously valid token must now be rejected
    const afterRes = await request(app)
      .get('/api/v1/admin/farmhouses')
      .set('Authorization', `Bearer ${adminBToken}`);
    expect(afterRes.status).toBe(401);
    expect([ErrorCode.SESSION_REVOKED, ErrorCode.USER_DISABLED]).toContain(
      afterRes.body.error.code
    );
  });

  it('AUTH-05 & FARM-03: Default-deny on ungranted permissions and strict permitted fields for Farmhouse Admin', async () => {
    // Farmhouse Admin cannot call Super Admin endpoints
    const saEndpointRes = await request(app)
      .get('/api/v1/superadmin/farmhouses')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(saEndpointRes.status).toBe(403);

    // Farmhouse Admin cannot modify Super Admin-controlled fields (e.g. isPublished)
    const forbiddenFieldRes = await request(app)
      .patch(`/api/v1/admin/farmhouses/${farmhouseAId}`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ isPublished: false });
    expect(forbiddenFieldRes.status).toBe(400);
    expect(forbiddenFieldRes.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);

    // Farmhouse Admin CAN update permitted profile fields
    const allowedFieldRes = await request(app)
      .patch(`/api/v1/admin/farmhouses/${farmhouseAId}`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ description: 'Updated operational description' });
    expect(allowedFieldRes.status).toBe(200);
    expect(allowedFieldRes.body.data.description).toBe('Updated operational description');
  });

  it('AVAIL-02: Concurrency test - two simultaneous holds for overlapping dates, only one succeeds', async () => {
    const results = await Promise.allSettled([
      BookingService.createInventoryHold(
        {
          farmhouseId: farmhouseAId,
          checkIn: '2026-12-01',
          checkOut: '2026-12-03',
          guestCount: 4,
        },
        customer1Id,
        { ipAddress: '127.0.0.1' }
      ),
      BookingService.createInventoryHold(
        {
          farmhouseId: farmhouseAId,
          checkIn: '2026-12-02',
          checkOut: '2026-12-04',
          guestCount: 4,
        },
        customer2Id,
        { ipAddress: '127.0.0.1' }
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it('AVAIL-01: Check-out date is exclusive (10 Dec to 11 Dec consumes only night of 10 Dec)', async () => {
    // 10 Dec -> 11 Dec
    const hold1 = await BookingService.createInventoryHold(
      {
        farmhouseId: farmhouseBId,
        checkIn: '2026-12-10',
        checkOut: '2026-12-11',
        guestCount: 4,
      },
      customer1Id,
      { ipAddress: '127.0.0.1' }
    );
    expect(hold1.id).toBeTruthy();

    // 11 Dec -> 12 Dec MUST succeed because 11 Dec check-out on hold1 is exclusive
    const hold2 = await BookingService.createInventoryHold(
      {
        farmhouseId: farmhouseBId,
        checkIn: '2026-12-11',
        checkOut: '2026-12-12',
        guestCount: 4,
      },
      customer2Id,
      { ipAddress: '127.0.0.1' }
    );
    expect(hold2.id).toBeTruthy();

    // 10 Dec -> 12 Dec MUST fail because it overlaps both nights
    await expect(
      BookingService.createInventoryHold(
        {
          farmhouseId: farmhouseBId,
          checkIn: '2026-12-10',
          checkOut: '2026-12-12',
          guestCount: 4,
        },
        customer1Id,
        { ipAddress: '127.0.0.1' }
      )
    ).rejects.toThrow();
  });

  it('Audit logs are recorded for state-changing actions', async () => {
    const auditCount = await prisma.auditLog.count({
      where: { actorId: adminAId },
    });
    expect(auditCount).toBeGreaterThan(0);
  });
});
