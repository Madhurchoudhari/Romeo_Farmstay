import dotenv from 'dotenv';
import {
  BookingMode,
  BookingState,
  DiscountType,
  PaymentState,
  PriceRuleType,
  PrismaClient,
  SettingScope,
} from '@prisma/client';
import { PermissionKey, RoleName, RoundingRule, SETTING_KEYS } from '@romeo/shared';
import { hashPassword } from '../src/lib/password.js';

dotenv.config();
dotenv.config({ path: '../../.env' });

const prisma = new PrismaClient();

const ROLE_PERMISSION_MAP: Record<RoleName, PermissionKey[]> = {
  [RoleName.SUPER_ADMIN]: Object.values(PermissionKey),
  [RoleName.FARMHOUSE_ADMIN]: [
    PermissionKey.FARMHOUSE_VIEW_OWN,
    PermissionKey.FARMHOUSE_UPDATE_OWN,
    PermissionKey.BOOKING_VIEW_OWN_FARMHOUSE,
    PermissionKey.MEDIA_VIEW_PRIVATE_OWN_FARMHOUSE,
    PermissionKey.CALENDAR_MANAGE_OWN,
    PermissionKey.PRICING_MANAGE_OWN,
    PermissionKey.COUPON_MANAGE,
    PermissionKey.BOOKING_SETTINGS_MANAGE_OWN,
    PermissionKey.BOOKING_APPROVE_REJECT_OWN,
    PermissionKey.BOOKING_CANCEL_OWN_FARMHOUSE,
    PermissionKey.BOOKING_CHECKIN_OUT_OWN,
    PermissionKey.PAYMENT_OFFLINE_RECORD_OWN,
    PermissionKey.REFUND_REQUEST_OWN,
    PermissionKey.STAFF_MANAGE,
    PermissionKey.BOOKING_CREATE_MANUAL,
    PermissionKey.PAYMENT_LINK_MANAGE,
    PermissionKey.CHAT_USE,
  ],
  [RoleName.CUSTOMER]: [
    PermissionKey.BOOKING_VIEW_OWN_CUSTOMER,
    PermissionKey.BOOKING_CANCEL_OWN_CUSTOMER,
  ],
};

async function seedRolesAndPermissions() {
  for (const key of Object.values(PermissionKey)) {
    await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key, description: `Permission ${key}` },
    });
  }

  for (const roleName of Object.values(RoleName)) {
    const existing = await prisma.role.findFirst({
      where: { name: roleName, farmhouseId: null },
    });
    const role = existing
      ? await prisma.role.update({
          where: { id: existing.id },
          data: { description: `${roleName} role` },
        })
      : await prisma.role.create({
          data: { name: roleName, description: `${roleName} role`, farmhouseId: null },
        });

    const permKeys = ROLE_PERMISSION_MAP[roleName];
    const perms = await prisma.permission.findMany({
      where: { key: { in: permKeys } },
    });

    for (const perm of perms) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
  }
}

async function seedGlobalSettings() {
  const defaults: Array<{ key: string; value: unknown; description: string }> = [
    {
      key: SETTING_KEYS.DEFAULT_BOOKING_MODE,
      value: BookingMode.INSTANT,
      description: 'Default booking mode for newly onboarded farmhouses',
    },
    {
      key: SETTING_KEYS.HOLD_TTL_MINUTES,
      value: 10,
      description: 'Temporary inventory hold duration in minutes during checkout',
    },
    {
      key: SETTING_KEYS.REQUEST_EXPIRY_MINUTES,
      value: 1440,
      description: 'Expiry window in minutes for unanswered Request-to-Book submissions',
    },
    {
      key: SETTING_KEYS.PAYMENT_RECONCILIATION_STALE_MINUTES,
      value: 15,
      description: 'Age in minutes before pending payments are reconciled against Razorpay',
    },
    {
      key: SETTING_KEYS.MAX_NIGHTS_DEFAULT,
      value: 30,
      description: 'Default maximum nights per booking',
    },
    {
      key: SETTING_KEYS.BOOKING_HORIZON_DAYS_DEFAULT,
      value: 365,
      description: 'Default booking horizon in days ahead',
    },
    {
      key: SETTING_KEYS.ROUNDING_RULE,
      value: RoundingRule.NEAREST_RUPEE,
      description: 'Rounding rule for taxes, fees, and totals',
    },
    {
      key: SETTING_KEYS.PAYMENT_LINK_EXPIRY_MINUTES,
      value: 60,
      description: 'Expiry window in minutes for Request-to-Book approval payment links',
    },
    {
      key: SETTING_KEYS.ADVANCE_PAYMENT_POLICY,
      value: { type: 'PERCENTAGE', value: 100 },
      description: 'Advance payment rule: FULL (100%) or partial percentage/fixed amount',
    },
    {
      key: SETTING_KEYS.CANCELLATION_POLICY_DEFAULTS,
      value: { freeCancellationHoursBeforeCheckIn: 48, lateFeePercent: 50, noShowFeePercent: 100 },
      description: 'Default cancellation cutoff windows and fee percentages',
    },
    {
      key: SETTING_KEYS.TAX_AND_FEE_RULES,
      value: { gstPercent: 12, serviceFeePercent: 0 },
      description: 'Default tax and platform service fee configuration (INR)',
    },
    {
      key: SETTING_KEYS.SEASONAL_PRECEDENCE,
      value: ['HOLIDAY', 'SEASONAL', 'WEEKEND', 'BASE'],
      description: 'Deterministic price rule precedence order',
    },
    {
      key: SETTING_KEYS.NEARBY_SEARCH_WINDOW_DAYS,
      value: 3,
      description: 'Days before/after requested dates to search for nearby suggestions',
    },
    {
      key: SETTING_KEYS.ALLOW_SHORTER_STAY_SUGGESTIONS,
      value: false,
      description: 'Whether nearby suggestions may offer shorter stays than requested',
    },
    {
      key: SETTING_KEYS.SUBSCRIPTION_GRACE_DAYS,
      value: 7,
      description: 'Grace period days after subscription expiry before restricting new bookings',
    },
    {
      key: SETTING_KEYS.SUBSCRIPTION_REQUIRED_FOR_LISTING,
      value: false,
      description: 'Whether an active subscription is required to publish a farmhouse',
    },
    {
      key: SETTING_KEYS.NOTIFICATION_CHANNELS,
      value: { otp: ['SMS'], booking: ['SMS', 'EMAIL', 'PUSH'] },
      description: 'Enabled notification channels per event category',
    },
  ];

  for (const item of defaults) {
    const existing = await prisma.setting.findFirst({
      where: { scope: SettingScope.GLOBAL, farmhouseId: null, key: item.key },
    });
    if (!existing) {
      await prisma.setting.create({
        data: {
          scope: SettingScope.GLOBAL,
          farmhouseId: null,
          key: item.key,
          value: item.value as object,
          description: item.description,
        },
      });
    }
  }
}

async function main() {
  await seedRolesAndPermissions();
  await seedGlobalSettings();

  const superAdminRole = await prisma.role.findFirstOrThrow({
    where: { name: RoleName.SUPER_ADMIN, farmhouseId: null },
  });
  const fhAdminRole = await prisma.role.findFirstOrThrow({
    where: { name: RoleName.FARMHOUSE_ADMIN, farmhouseId: null },
  });
  const customerRole = await prisma.role.findFirstOrThrow({
    where: { name: RoleName.CUSTOMER, farmhouseId: null },
  });

  // 1. Locations
  const lonavala = await prisma.location.upsert({
    where: { slug: 'lonavala-maharashtra' },
    update: {},
    create: { name: 'Lonavala', slug: 'lonavala-maharashtra', state: 'Maharashtra' },
  });

  const karjat = await prisma.location.upsert({
    where: { slug: 'karjat-maharashtra' },
    update: {},
    create: { name: 'Karjat', slug: 'karjat-maharashtra', state: 'Maharashtra' },
  });

  // 2. Super Admin (1)
  const superAdminHash = await hashPassword('SuperAdmin@123');
  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@romeofarmstay.local' },
    update: {},
    create: {
      email: 'superadmin@romeofarmstay.local',
      passwordHash: superAdminHash,
      fullName: 'Roamio Platform Super Admin',
      phone: '+919900000001',
      isActive: true,
      userRoles: { create: { roleId: superAdminRole.id } },
    },
  });

  // 3. Farmhouses (2)
  const farmhouseA = await prisma.farmhouse.upsert({
    where: { slug: 'romeo-valley-retreat' },
    update: {},
    create: {
      name: 'Romeo Valley Retreat',
      slug: 'romeo-valley-retreat',
      description: 'Private hillside farmhouse with pool and lawn in Lonavala.',
      locationId: lonavala.id,
      addressLine1: 'Plot 14, Tungarli Hills',
      city: 'Lonavala',
      state: 'Maharashtra',
      pincode: '410401',
      contactPhone: '+919900000010',
      contactEmail: 'valley@romeofarmstay.local',
      timezone: 'Asia/Kolkata',
      bookingMode: BookingMode.INSTANT,
      maxGuests: 12,
      baseGuests: 6,
      bedrooms: 4,
      bathrooms: 4,
      minNights: 1,
      isActive: true,
      isPublished: true,
    },
  });

  const farmhouseB = await prisma.farmhouse.upsert({
    where: { slug: 'romeo-riverside-manor' },
    update: {},
    create: {
      name: 'Romeo Riverside Manor',
      slug: 'romeo-riverside-manor',
      description: 'Riverside estate with orchard and bonfire courtyard in Karjat.',
      locationId: karjat.id,
      addressLine1: 'Survey 22, Ulhas River Road',
      city: 'Karjat',
      state: 'Maharashtra',
      pincode: '410201',
      contactPhone: '+919900000020',
      contactEmail: 'riverside@romeofarmstay.local',
      timezone: 'Asia/Kolkata',
      bookingMode: BookingMode.REQUEST_TO_BOOK,
      maxGuests: 16,
      baseGuests: 8,
      bedrooms: 5,
      bathrooms: 5,
      minNights: 1,
      isActive: true,
      isPublished: true,
    },
  });

  // 4. Farmhouse Admins (2, one per farmhouse)
  const adminPasswordHash = await hashPassword('FarmAdmin@123');
  const adminA = await prisma.user.upsert({
    where: { email: 'admin.valley@romeofarmstay.local' },
    update: {},
    create: {
      email: 'admin.valley@romeofarmstay.local',
      passwordHash: adminPasswordHash,
      fullName: 'Valley Farmhouse Admin',
      phone: '+919900000011',
      isActive: true,
      userRoles: { create: { roleId: fhAdminRole.id } },
    },
  });

  const adminB = await prisma.user.upsert({
    where: { email: 'admin.riverside@romeofarmstay.local' },
    update: {},
    create: {
      email: 'admin.riverside@romeofarmstay.local',
      passwordHash: adminPasswordHash,
      fullName: 'Riverside Farmhouse Admin',
      phone: '+919900000021',
      isActive: true,
      userRoles: { create: { roleId: fhAdminRole.id } },
    },
  });

  await prisma.adminFarmhouseAssignment.upsert({
    where: { userId_farmhouseId: { userId: adminA.id, farmhouseId: farmhouseA.id } },
    update: { isActive: true },
    create: {
      userId: adminA.id,
      farmhouseId: farmhouseA.id,
      assignedBy: superAdmin.id,
      isActive: true,
    },
  });

  await prisma.adminFarmhouseAssignment.upsert({
    where: { userId_farmhouseId: { userId: adminB.id, farmhouseId: farmhouseB.id } },
    update: { isActive: true },
    create: {
      userId: adminB.id,
      farmhouseId: farmhouseB.id,
      assignedBy: superAdmin.id,
      isActive: true,
    },
  });

  // 5. Sample Customers
  const customer1 = await prisma.user.upsert({
    where: { phone: '+919811111111' },
    update: {},
    create: {
      phone: '+919811111111',
      email: 'aarav.sharma@example.com',
      fullName: 'Aarav Sharma',
      isActive: true,
      userRoles: { create: { roleId: customerRole.id } },
      customerProfile: { create: { phoneVerifiedAt: new Date(), city: 'Mumbai' } },
    },
  });

  const customer2 = await prisma.user.upsert({
    where: { phone: '+919822222222' },
    update: {},
    create: {
      phone: '+919822222222',
      email: 'priya.nair@example.com',
      fullName: 'Priya Nair',
      isActive: true,
      userRoles: { create: { roleId: customerRole.id } },
      customerProfile: { create: { phoneVerifiedAt: new Date(), city: 'Pune' } },
    },
  });

  // 6. Sample Price Rules (amounts in paise, INR)
  const existingRulesA = await prisma.priceRule.count({ where: { farmhouseId: farmhouseA.id } });
  if (existingRulesA === 0) {
    await prisma.priceRule.createMany({
      data: [
        {
          farmhouseId: farmhouseA.id,
          name: 'Base Weekday Rate',
          ruleType: PriceRuleType.BASE,
          amountPaise: 1200000, // INR 12,000
          priority: 1,
        },
        {
          farmhouseId: farmhouseA.id,
          name: 'Weekend Rate (Fri-Sun)',
          ruleType: PriceRuleType.WEEKEND,
          amountPaise: 1600000, // INR 16,000
          daysOfWeek: [5, 6, 0],
          priority: 10,
        },
      ],
    });
  }

  const existingRulesB = await prisma.priceRule.count({ where: { farmhouseId: farmhouseB.id } });
  if (existingRulesB === 0) {
    await prisma.priceRule.createMany({
      data: [
        {
          farmhouseId: farmhouseB.id,
          name: 'Base Weekday Rate',
          ruleType: PriceRuleType.BASE,
          amountPaise: 1500000, // INR 15,000
          priority: 1,
        },
        {
          farmhouseId: farmhouseB.id,
          name: 'Weekend Rate (Fri-Sun)',
          ruleType: PriceRuleType.WEEKEND,
          amountPaise: 2000000, // INR 20,000
          daysOfWeek: [5, 6, 0],
          priority: 10,
        },
      ],
    });
  }

  // 7. Sample Bookings (1 per farmhouse) for Phase 1 RBAC/tenant isolation verification
  await prisma.booking.upsert({
    where: { referenceCode: 'RF-SEED-0001' },
    update: {},
    create: {
      referenceCode: 'RF-SEED-0001',
      farmhouseId: farmhouseA.id,
      customerId: customer1.id,
      checkIn: new Date('2026-12-20T00:00:00.000Z'),
      checkOut: new Date('2026-12-22T00:00:00.000Z'),
      guestCount: 6,
      bookingState: BookingState.CONFIRMED,
      paymentState: PaymentState.PAID,
      currency: 'INR',
      totalPaise: 3200000,
      amountDueNow: 3200000,
      amountDueLater: 0,
      priceSnapshot: { nights: 2, basePaise: 3200000, currency: 'INR' },
      policySnapshot: { freeCancellationHoursBeforeCheckIn: 48 },
    },
  });

  await prisma.booking.upsert({
    where: { referenceCode: 'RF-SEED-0002' },
    update: {},
    create: {
      referenceCode: 'RF-SEED-0002',
      farmhouseId: farmhouseB.id,
      customerId: customer2.id,
      checkIn: new Date('2026-12-24T00:00:00.000Z'),
      checkOut: new Date('2026-12-26T00:00:00.000Z'),
      guestCount: 8,
      bookingState: BookingState.CONFIRMED,
      paymentState: PaymentState.PAID,
      currency: 'INR',
      totalPaise: 4000000,
      amountDueNow: 4000000,
      amountDueLater: 0,
      priceSnapshot: { nights: 2, basePaise: 4000000, currency: 'INR' },
      policySnapshot: { freeCancellationHoursBeforeCheckIn: 48 },
    },
  });

  // 8. Extra farmhouses, seasonal/holiday rules, add-ons, coupons, and blocks for Phase 2 search & quotes
  const farmhouseC = await prisma.farmhouse.upsert({
    where: { slug: 'romeo-pine-villa' },
    update: {},
    create: {
      name: 'Romeo Pine Villa',
      slug: 'romeo-pine-villa',
      description: 'Cozy pine-grove villa with heated plunge pool in Lonavala.',
      locationId: lonavala.id,
      city: 'Lonavala',
      state: 'Maharashtra',
      timezone: 'Asia/Kolkata',
      bookingMode: BookingMode.INSTANT,
      maxGuests: 8,
      baseGuests: 4,
      allowExtraGuests: true,
      extraGuestLimit: 2,
      extraGuestChargePaise: 150000,
      minNights: 1,
      maxNights: 14,
      isActive: true,
      isPublished: true,
    },
  });

  if ((await prisma.priceRule.count({ where: { farmhouseId: farmhouseC.id } })) === 0) {
    await prisma.priceRule.createMany({
      data: [
        {
          farmhouseId: farmhouseC.id,
          name: 'Base Weekday Rate',
          ruleType: PriceRuleType.BASE,
          amountPaise: 1000000,
          priority: 1,
        },
        {
          farmhouseId: farmhouseC.id,
          name: 'Winter Peak Season',
          ruleType: PriceRuleType.SEASONAL,
          amountPaise: 1400000,
          startDate: new Date('2026-12-15T00:00:00.000Z'),
          endDate: new Date('2027-01-05T00:00:00.000Z'),
          priority: 20,
        },
        {
          farmhouseId: farmhouseC.id,
          name: 'New Year Eve Special',
          ruleType: PriceRuleType.HOLIDAY,
          amountPaise: 2500000,
          startDate: new Date('2026-12-31T00:00:00.000Z'),
          endDate: new Date('2026-12-31T00:00:00.000Z'),
          priority: 50,
        },
      ],
    });
  }

  if ((await prisma.addOn.count({ where: { farmhouseId: farmhouseC.id } })) === 0) {
    await prisma.addOn.create({
      data: {
        farmhouseId: farmhouseC.id,
        name: 'Bonfire & BBQ Setup',
        amountPaise: 200000,
        perNight: false,
        perGuest: false,
      },
    });
  }

  await prisma.coupon.upsert({
    where: { code: 'WELCOME10' },
    update: {},
    create: {
      code: 'WELCOME10',
      discountType: DiscountType.PERCENTAGE,
      discountValue: 10,
      maxDiscountPaise: 500000,
      minBookingPaise: 500000,
      usageLimit: 100,
      isActive: true,
    },
  });

  if ((await prisma.dateBlock.count({ where: { farmhouseId: farmhouseC.id } })) === 0) {
    await prisma.dateBlock.create({
      data: {
        farmhouseId: farmhouseC.id,
        checkIn: new Date('2026-12-18T00:00:00.000Z'),
        checkOut: new Date('2026-12-19T00:00:00.000Z'),
        reason: 'Pool maintenance',
      },
    });
  }

  console.info('Seed completed successfully.');
}

main()
  .catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
