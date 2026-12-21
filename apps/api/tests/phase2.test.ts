import {
  AvailabilityStatus,
  BookingState,
  DiscountType,
  ErrorCode,
  PaymentState,
  PriceRuleType,
  RoleName,
  SettingScope,
  UnavailableReason,
  type QuoteBreakdown,
} from '@romeo/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { hashToken } from '../src/lib/jwt.js';
import { hashPassword } from '../src/lib/password.js';
import { prisma } from '../src/lib/prisma.js';
import { AvailabilityService } from '../src/services/availability.service.js';
import { HoldService } from '../src/services/hold.service.js';
import { PricingService } from '../src/services/pricing.service.js';
import { SearchService } from '../src/services/search.service.js';

const app = createApp();

describe('Romeo Farmstay - Phase 2 Booking Engine', () => {
  const suffix = Date.now().toString(36);
  let locationId = '';
  let farmhouse1Id = '';
  let farmhouse2Id = '';
  let admin1Id = '';
  let customerId = '';
  let admin1Token = '';
  let customerToken = '';
  let addOnId = '';

  beforeAll(async () => {
    await prisma.$connect();

    const fhAdminRole = await prisma.role.findFirstOrThrow({
      where: { name: RoleName.FARMHOUSE_ADMIN, farmhouseId: null },
    });
    const customerRole = await prisma.role.findFirstOrThrow({
      where: { name: RoleName.CUSTOMER, farmhouseId: null },
    });

    const loc = await prisma.location.create({
      data: {
        name: `TestLoc-${suffix}`,
        slug: `testloc-${suffix}`,
        state: 'Maharashtra',
      },
    });
    locationId = loc.id;

    const fh1 = await prisma.farmhouse.create({
      data: {
        name: `Alpha Villa ${suffix}`,
        slug: `alpha-villa-${suffix}`,
        locationId,
        city: `TestLoc-${suffix}`,
        state: 'Maharashtra',
        timezone: 'Asia/Kolkata',
        maxGuests: 6,
        baseGuests: 4,
        allowExtraGuests: true,
        extraGuestLimit: 2,
        extraGuestChargePaise: 100000, // INR 1,000/night
        minNights: 2,
        maxNights: 10,
        bookingHorizonDays: 365,
        isActive: true,
        isPublished: true,
      },
    });
    farmhouse1Id = fh1.id;

    const fh2 = await prisma.farmhouse.create({
      data: {
        name: `Beta Villa ${suffix}`,
        slug: `beta-villa-${suffix}`,
        locationId,
        city: `TestLoc-${suffix}`,
        state: 'Maharashtra',
        timezone: 'Asia/Kolkata',
        maxGuests: 4,
        minNights: 1,
        maxNights: 10,
        bookingHorizonDays: 365,
        isActive: true,
        isPublished: true,
      },
    });
    farmhouse2Id = fh2.id;

    // Price rules for fh1: BASE = 10,000, WEEKEND (Sat=6, Sun=0) = 15,000, SEASONAL = 18,000, HOLIDAY = 25,000
    await prisma.priceRule.createMany({
      data: [
        {
          farmhouseId: farmhouse1Id,
          name: 'Base',
          ruleType: PriceRuleType.BASE,
          amountPaise: 1000000,
          priority: 1,
        },
        {
          farmhouseId: farmhouse1Id,
          name: 'Weekend',
          ruleType: PriceRuleType.WEEKEND,
          amountPaise: 1500000,
          daysOfWeek: [0, 6],
          priority: 10,
        },
        {
          farmhouseId: farmhouse1Id,
          name: 'Seasonal',
          ruleType: PriceRuleType.SEASONAL,
          amountPaise: 1800000,
          startDate: new Date('2027-03-10T00:00:00.000Z'),
          endDate: new Date('2027-03-15T00:00:00.000Z'),
          priority: 20,
        },
        {
          farmhouseId: farmhouse1Id,
          name: 'Holiday',
          ruleType: PriceRuleType.HOLIDAY,
          amountPaise: 2500000,
          startDate: new Date('2027-03-13T00:00:00.000Z'),
          endDate: new Date('2027-03-13T00:00:00.000Z'),
          priority: 30,
        },
        {
          farmhouseId: farmhouse2Id,
          name: 'Base',
          ruleType: PriceRuleType.BASE,
          amountPaise: 800000,
          priority: 1,
        },
      ],
    });

    const addOn = await prisma.addOn.create({
      data: {
        farmhouseId: farmhouse1Id,
        name: 'Chef Dinner',
        amountPaise: 200000,
        perNight: false,
        perGuest: false,
      },
    });
    addOnId = addOn.id;

    // Coupons
    await prisma.coupon.createMany({
      data: [
        {
          code: `SAVE20_${suffix.toUpperCase()}`,
          farmhouseId: farmhouse1Id,
          discountType: DiscountType.PERCENTAGE,
          discountValue: 20,
          maxDiscountPaise: 500000,
          minBookingPaise: 1000000,
          usageLimit: 5,
          isActive: true,
        },
        {
          code: `EXPIRED_${suffix.toUpperCase()}`,
          discountType: DiscountType.FIXED,
          discountValue: 100000,
          validUntil: new Date('2020-01-01T00:00:00.000Z'),
          isActive: true,
        },
      ],
    });

    // Admin for fh1
    const pwHash = await hashPassword('Phase2Admin@123');
    const a1 = await prisma.user.create({
      data: {
        email: `p2admin.${suffix}@test.local`,
        passwordHash: pwHash,
        fullName: 'Phase 2 Admin',
        isActive: true,
        userRoles: { create: { roleId: fhAdminRole.id } },
        farmhouseAssignments: { create: { farmhouseId: farmhouse1Id, isActive: true } },
      },
    });
    admin1Id = a1.id;

    const loginRes = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: a1.email, password: 'Phase2Admin@123' });
    admin1Token = loginRes.body.data.accessToken;

    // Customer
    const c1 = await prisma.user.create({
      data: {
        phone: `+9196000${Math.floor(10000 + Math.random() * 89999)}`,
        fullName: 'Phase 2 Customer',
        isActive: true,
        userRoles: { create: { roleId: customerRole.id } },
      },
    });
    customerId = c1.id;

    const { signAccessToken } = await import('../src/lib/jwt.js');
    const sess = await prisma.session.create({
      data: {
        userId: customerId,
        refreshTokenHash: hashToken(`p2-refresh-${suffix}`),
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    customerToken = signAccessToken({
      sub: customerId,
      sessionId: sess.id,
      roles: [RoleName.CUSTOMER],
    });
  });

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { farmhouseId: { in: [farmhouse1Id, farmhouse2Id] } } });
    await prisma.inventoryHold.deleteMany({
      where: { farmhouseId: { in: [farmhouse1Id, farmhouse2Id] } },
    });
    await prisma.dateBlock.deleteMany({
      where: { farmhouseId: { in: [farmhouse1Id, farmhouse2Id] } },
    });
    await prisma.coupon.deleteMany({ where: { code: { contains: suffix.toUpperCase() } } });
    await prisma.farmhouse.deleteMany({ where: { id: { in: [farmhouse1Id, farmhouse2Id] } } });
    await prisma.location.deleteMany({ where: { id: locationId } });
    await prisma.user.deleteMany({ where: { id: { in: [admin1Id, customerId] } } });
    await prisma.$disconnect();
  });

  it('AVAIL-01 & AVAIL-02 & Idempotency: exclusive checkout, concurrent holds, and idempotent hold creation', async () => {
    // Idempotency: same key twice returns identical hold
    const idemKey = `idem-${suffix}-1`;
    const h1 = await request(app)
      .post('/api/v1/customer/holds')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        farmhouseId: farmhouse2Id,
        checkIn: '2027-02-10',
        checkOut: '2027-02-11',
        guestCount: 2,
        idempotencyKey: idemKey,
      });
    expect(h1.status).toBe(201);

    const h1Retry = await request(app)
      .post('/api/v1/customer/holds')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        farmhouseId: farmhouse2Id,
        checkIn: '2027-02-10',
        checkOut: '2027-02-11',
        guestCount: 2,
        idempotencyKey: idemKey,
      });
    expect(h1Retry.status).toBe(201);
    expect(h1Retry.body.data.id).toBe(h1.body.data.id);

    // AVAIL-01: 2027-02-11 to 2027-02-12 succeeds because 2027-02-11 checkout is exclusive
    const h2 = await request(app)
      .post('/api/v1/customer/holds')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        farmhouseId: farmhouse2Id,
        checkIn: '2027-02-11',
        checkOut: '2027-02-12',
        guestCount: 2,
      });
    expect(h2.status).toBe(201);

    // AVAIL-02: two concurrent holds on overlapping dates -> only one succeeds
    const [rA, rB] = await Promise.all([
      request(app)
        .post('/api/v1/customer/holds')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          farmhouseId: farmhouse1Id,
          checkIn: '2027-02-15',
          checkOut: '2027-02-18',
          guestCount: 4,
        }),
      request(app)
        .post('/api/v1/customer/holds')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          farmhouseId: farmhouse1Id,
          checkIn: '2027-02-16',
          checkOut: '2027-02-19',
          guestCount: 4,
        }),
    ]);

    const statuses = [rA.status, rB.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('AVAIL-03 & AVAIL-04: Admin block rejected over booking/hold, and expired hold releases dates', async () => {
    // Create an active hold on fh1 for 2027-03-01..2027-03-03
    const holdRes = await request(app)
      .post('/api/v1/customer/holds')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        farmhouseId: farmhouse1Id,
        checkIn: '2027-03-01',
        checkOut: '2027-03-03',
        guestCount: 4,
      });
    expect(holdRes.status).toBe(201);
    const holdId = holdRes.body.data.id as string;

    // AVAIL-03: Admin tries to block overlapping dates -> 409 DATE_CONFLICT
    const blockConflict = await request(app)
      .post(`/api/v1/admin/farmhouses/${farmhouse1Id}/date-blocks`)
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ checkIn: '2027-03-02', checkOut: '2027-03-04', reason: 'Maintenance' });
    expect(blockConflict.status).toBe(409);
    expect(blockConflict.body.error.code).toBe(ErrorCode.DATE_CONFLICT);

    // AVAIL-04: Force hold expiry in DB -> dates are lazily available immediately & expire job cleans up
    await prisma.inventoryHold.update({
      where: { id: holdId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const availAfterExpiry = await AvailabilityService.checkFarmhouseAvailability(
      farmhouse1Id,
      '2027-03-01',
      '2027-03-03',
      4
    );
    expect(availAfterExpiry.available).toBe(true);

    const expiredCount = await HoldService.expireStaleHolds();
    expect(expiredCount).toBeGreaterThanOrEqual(1);
  });

  it('PRICE-01 to PRICE-05: Precedence, extra guests, add-ons, coupons, advance, and live rule update', async () => {
    // 2027-03-12 (Fri -> Seasonal 18k), 2027-03-13 (Sat -> Holiday 25k > Seasonal > Weekend), 2027-03-14 (Sun -> Seasonal 18k)
    // Total accommodation = 18,000 + 25,000 + 18,000 = 61,000 INR = 6,100,000 paise
    // Guests = 5 (1 extra guest * 1,000 * 3 nights = 3,000 INR = 300,000 paise)
    // Add-on Chef Dinner = 2,000 INR = 200,000 paise
    // Subtotal = 6,600,000 paise
    // Coupon SAVE20 = 20% capped at 500,000 paise -> Discount = 500,000 paise
    const quoteRes = await request(app).get(
      `/api/v1/public/farmhouses/${farmhouse1Id}/quote?check_in=2027-03-12&check_out=2027-03-15&guests=5&coupon=SAVE20_${suffix.toUpperCase()}&add_ons=${addOnId}`
    );
    expect(quoteRes.status).toBe(200);
    const quote = quoteRes.body.data.quote as QuoteBreakdown;
    expect(quote.accommodationPaise).toBe(6100000);
    expect(quote.extraGuestPaise).toBe(300000);
    expect(quote.addOnsPaise).toBe(200000);
    expect(quote.discountPaise).toBe(500000);
    expect(quote.coupon?.applied).toBe(true);
    expect(quote.amountDueNow + quote.amountDueLater).toBe(quote.totalPaise);

    // Expired coupon returns clear rejection reason
    const expQuote = await PricingService.calculateQuote({
      farmhouseId: farmhouse1Id,
      checkIn: '2027-03-12',
      checkOut: '2027-03-15',
      guestCount: 4,
      couponCode: `EXPIRED_${suffix.toUpperCase()}`,
    });
    expect(expQuote.coupon?.applied).toBe(false);
    expect(expQuote.coupon?.rejectionReason).toBe('Coupon has expired');

    // PRICE-05: Admin updates booking settings (50% advance) -> quote reflects immediately
    const setRes = await request(app)
      .patch(`/api/v1/admin/farmhouses/${farmhouse1Id}/booking-settings`)
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ advancePolicy: { type: 'PERCENTAGE', value: 50 } });
    expect(setRes.status).toBe(200);

    const updatedQuote = await PricingService.calculateQuote({
      farmhouseId: farmhouse1Id,
      checkIn: '2027-03-12',
      checkOut: '2027-03-15',
      guestCount: 4,
    });
    expect(updatedQuote.amountDueNow).toBeLessThan(updatedQuote.totalPaise);
    expect(updatedQuote.amountDueLater).toBeGreaterThan(0);

    // Reset advance policy
    await prisma.setting.deleteMany({
      where: { scope: SettingScope.FARMHOUSE, farmhouseId: farmhouse1Id },
    });
  });

  it('SEARCH-01 to SEARCH-05 & AVAIL-05/06/07: Smart search, sorting, validation, and arrive-1-day-later suggestion', async () => {
    // Book fh1 for 2027-04-10..2027-04-12 (blocks 10 & 11 April; 11 April -> 13 April is free -> shift_days: 1)
    await prisma.booking.create({
      data: {
        referenceCode: `RF-P2-${suffix}`,
        farmhouseId: farmhouse1Id,
        customerId,
        checkIn: new Date('2027-04-10T00:00:00.000Z'),
        checkOut: new Date('2027-04-11T00:00:00.000Z'),
        guestCount: 4,
        bookingState: BookingState.CONFIRMED,
        paymentState: PaymentState.PAID,
        totalPaise: 1000000,
        amountDueNow: 1000000,
        priceSnapshot: {},
        policySnapshot: {},
      },
    });

    // SEARCH-01 & AVAIL-05/06: Search TestLoc for 2027-04-10..2027-04-12 (2 nights, 4 guests)
    // fh2 is AVAILABLE (sorted first), fh1 is UNAVAILABLE (BOOKED) with suggestion 2027-04-11..2027-04-13 (shift_days: 1)
    const searchRes = await request(app).get(
      `/api/v1/public/search?location=TestLoc-${suffix}&check_in=2027-04-10&check_out=2027-04-12&guests=4`
    );
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data).toHaveLength(2);
    expect(searchRes.body.data[0].id).toBe(farmhouse2Id);
    expect(searchRes.body.data[0].availability_status).toBe(AvailabilityStatus.AVAILABLE);

    expect(searchRes.body.data[1].id).toBe(farmhouse1Id);
    expect(searchRes.body.data[1].availability_status).toBe(AvailabilityStatus.UNAVAILABLE);
    expect(searchRes.body.data[1].unavailable_reason).toBe(UnavailableReason.BOOKED);
    expect(searchRes.body.data[1].suggestion).toEqual({
      check_in: '2027-04-11',
      check_out: '2027-04-13',
      nights: 2,
      shift_days: 1,
    });

    // SEARCH-02 & SEARCH-03: Past check-in & check_out <= check_in
    const pastRes = await request(app).get(
      '/api/v1/public/search?check_in=2020-01-01&check_out=2020-01-03&guests=2'
    );
    expect(pastRes.status).toBe(400);

    const badRangeRes = await request(app).get(
      '/api/v1/public/search?check_in=2027-04-12&check_out=2027-04-12&guests=2'
    );
    expect(badRangeRes.status).toBe(400);

    // SEARCH-04: Guests exceed capacity
    const capRes = await request(app).get(
      `/api/v1/public/search?location=TestLoc-${suffix}&check_in=2027-04-20&check_out=2027-04-22&guests=10`
    );
    expect(capRes.status).toBe(200);
    expect(capRes.body.data[0].unavailable_reason).toBe(UnavailableReason.CAPACITY);

    // AVAIL-07: If dates become booked before hold, HoldService rejects cleanly
    const staleHold = await request(app)
      .post('/api/v1/customer/holds')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        farmhouseId: farmhouse1Id,
        checkIn: '2027-04-10',
        checkOut: '2027-04-12',
        guestCount: 4,
      });
    expect(staleHold.status).toBe(409);
  });

  it('Timezone test: stay near midnight UTC evaluates against farmhouse local date (Asia/Kolkata)', async () => {
    // At 2026-12-01T19:00:00.000Z, Asia/Kolkata (UTC+5:30) is already 2026-12-02 00:30:00
    const nearMidnightUtc = new Date('2026-12-01T19:00:00.000Z');

    const pastInIst = await AvailabilityService.checkFarmhouseAvailability(
      farmhouse1Id,
      '2026-12-01',
      '2026-12-03',
      2,
      prisma,
      nearMidnightUtc
    );
    expect(pastInIst.available).toBe(false);
    expect(pastInIst.unavailableReason).toBe(UnavailableReason.HORIZON);

    const todayInIst = await AvailabilityService.checkFarmhouseAvailability(
      farmhouse1Id,
      '2026-12-02',
      '2026-12-04',
      2,
      prisma,
      nearMidnightUtc
    );
    expect(todayInIst.available).toBe(true);
  });

  it('Performance sanity: 200 farmhouses & 5,000 bookings evaluated in a single batched search', async () => {
    const perfLoc = await prisma.location.create({
      data: { name: `PerfLoc-${suffix}`, slug: `perfloc-${suffix}`, state: 'Goa' },
    });

    const farmhouseRows = Array.from({ length: 200 }, (_, i) => ({
      name: `Perf FH ${i}`,
      slug: `perf-fh-${suffix}-${i}`,
      locationId: perfLoc.id,
      city: `PerfLoc-${suffix}`,
      state: 'Goa',
      maxGuests: 8,
      minNights: 1,
      maxNights: 30,
      isActive: true,
      isPublished: true,
    }));

    await prisma.farmhouse.createMany({ data: farmhouseRows });
    const createdFhs = await prisma.farmhouse.findMany({
      where: { locationId: perfLoc.id },
      select: { id: true },
    });

    // 5,000 non-overlapping bookings (25 per farmhouse)
    const bookingRows: Array<{
      referenceCode: string;
      farmhouseId: string;
      customerId: string;
      checkIn: Date;
      checkOut: Date;
      guestCount: number;
      bookingState: BookingState;
      paymentState: PaymentState;
      totalPaise: number;
      amountDueNow: number;
      priceSnapshot: object;
      policySnapshot: object;
    }> = [];

    createdFhs.forEach((fh, f) => {
      for (let b = 0; b < 25; b += 1) {
        const startDay = new Date(Date.UTC(2027, 5, 1 + b * 2));
        const endDay = new Date(Date.UTC(2027, 5, 2 + b * 2));
        bookingRows.push({
          referenceCode: `RF-PERF-${suffix}-${f}-${b}`,
          farmhouseId: fh.id,
          customerId,
          checkIn: startDay,
          checkOut: endDay,
          guestCount: 2,
          bookingState: BookingState.CONFIRMED,
          paymentState: PaymentState.PAID,
          totalPaise: 1000000,
          amountDueNow: 1000000,
          priceSnapshot: {},
          policySnapshot: {},
        });
      }
    });
    await prisma.booking.createMany({ data: bookingRows });

    const startMs = performance.now();
    const res = await SearchService.searchFarmhouses({
      location: `PerfLoc-${suffix}`,
      check_in: '2027-06-01',
      check_out: '2027-06-03',
      guests: 2,
      page: 1,
      limit: 20,
      sort: 'recommended',
      sortOrder: 'desc',
    });
    const elapsedMs = performance.now() - startMs;

    expect(res.meta.total).toBe(200);
    expect(res.data).toHaveLength(20);
    expect(elapsedMs).toBeLessThan(2000);
    console.info(`[PERF] 200 farmhouses + 5,000 bookings search completed in ${elapsedMs.toFixed(1)}ms`);

    // Cleanup perf dataset
    await prisma.booking.deleteMany({ where: { farmhouse: { locationId: perfLoc.id } } });
    await prisma.farmhouse.deleteMany({ where: { locationId: perfLoc.id } });
    await prisma.location.delete({ where: { id: perfLoc.id } });
  });

  it('COUPON-01: Farmhouse admin coupon CRUD is tenant-scoped', async () => {
    // List fh1 coupons (seeded SAVE20_/EXPIRED_ exist)
    const listRes = await request(app)
      .get(`/api/v1/admin/farmhouses/${farmhouse1Id}/coupons?limit=50`)
      .set('Authorization', `Bearer ${admin1Token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(
      listRes.body.data.some((c: { code: string }) =>
        c.code.startsWith(`SAVE20_${suffix.toUpperCase()}`)
      )
    ).toBe(true);

    // Create a new coupon via API
    const code = `ADMIN20_${suffix.toUpperCase()}`;
    const createRes = await request(app)
      .post(`/api/v1/admin/farmhouses/${farmhouse1Id}/coupons`)
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({
        code,
        discountType: 'PERCENTAGE',
        discountValue: 15,
        usageLimit: 10,
      });
    expect(createRes.status).toBe(201);
    const couponId = createRes.body.data.id as string;
    expect(createRes.body.data.code).toBe(code);
    expect(createRes.body.data.farmhouseId).toBe(farmhouse1Id);

    // Duplicate code rejected
    const dupRes = await request(app)
      .post(`/api/v1/admin/farmhouses/${farmhouse1Id}/coupons`)
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ code, discountType: 'PERCENTAGE', discountValue: 5 });
    expect(dupRes.status).toBe(409);

    // Toggle inactive
    const patchRes = await request(app)
      .patch(`/api/v1/admin/farmhouses/${farmhouse1Id}/coupons/${couponId}`)
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ isActive: false });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.isActive).toBe(false);

    // Usage stats endpoint
    const usageRes = await request(app)
      .get(`/api/v1/admin/coupons/${couponId}/usage`)
      .set('Authorization', `Bearer ${admin1Token}`);
    expect(usageRes.status).toBe(200);
    expect(usageRes.body.data.code).toBe(code);

    // Tenant isolation: admin1 is NOT assigned to farmhouse2 -> 403
    const crossRes = await request(app)
      .get(`/api/v1/admin/farmhouses/${farmhouse2Id}/coupons`)
      .set('Authorization', `Bearer ${admin1Token}`);
    expect(crossRes.status).toBe(403);

    // Customer role lacks COUPON_MANAGE -> 403
    const custRes = await request(app)
      .get(`/api/v1/admin/farmhouses/${farmhouse1Id}/coupons`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custRes.status).toBe(403);

    // Delete
    const delRes = await request(app)
      .delete(`/api/v1/admin/farmhouses/${farmhouse1Id}/coupons/${couponId}`)
      .set('Authorization', `Bearer ${admin1Token}`);
    expect(delRes.status).toBe(200);
  });

  it('PUBLIC-DETAIL-01: Public farmhouse detail returns profile, media, amenities and policy', async () => {
    const amenity = await prisma.amenity.create({
      data: { name: `Pool-${suffix}`, slug: `pool-${suffix}`, category: 'Outdoor' },
    });
    await prisma.farmhouseAmenity.create({
      data: { farmhouseId: farmhouse1Id, amenityId: amenity.id },
    });
    await prisma.farmhouseMedia.create({
      data: {
        farmhouseId: farmhouse1Id,
        url: 'https://example.com/pool.jpg',
        mediaType: 'IMAGE',
        caption: 'Pool view',
        sortOrder: 1,
        isPrivate: false,
      },
    });
    await prisma.farmhouseMedia.create({
      data: {
        farmhouseId: farmhouse1Id,
        url: 'https://example.com/secret.jpg',
        mediaType: 'IMAGE',
        isPrivate: true,
      },
    });
    await prisma.farmhousePolicy.create({
      data: {
        farmhouseId: farmhouse1Id,
        version: 1,
        cancellationRules: { freeCancellationHoursBeforeCheckIn: 48, lateFeePercent: 50 },
        houseRules: ['No smoking', 'No parties'],
        isActive: true,
      },
    });

    const res = await request(app).get(
      `/api/v1/public/farmhouses/alpha-villa-${suffix}`
    );
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(farmhouse1Id);
    expect(res.body.data.slug).toBe(`alpha-villa-${suffix}`);
    expect(res.body.data.bookingMode).toBe('INSTANT');
    expect(res.body.data.maxGuests).toBe(6);
    expect(res.body.data.starting_price_paise).toBe(1000000);
    expect(res.body.data.media).toHaveLength(1);
    expect(res.body.data.media[0].url).toBe('https://example.com/pool.jpg');
    expect(res.body.data.amenities.map((a: { slug: string }) => a.slug)).toContain(
      `pool-${suffix}`
    );
    expect(res.body.data.policy.version).toBe(1);
    expect(res.body.data.policy.houseRules).toEqual(['No smoking', 'No parties']);
    expect(res.body.data.contactEmail).toBeUndefined();

    // Unknown slug -> 404
    const missing = await request(app).get('/api/v1/public/farmhouses/does-not-exist');
    expect(missing.status).toBe(404);
  });
});
