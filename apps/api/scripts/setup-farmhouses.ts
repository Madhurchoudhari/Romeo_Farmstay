import { prisma } from '../src/lib/prisma.js';
import { BookingMode, PriceRuleType } from '@prisma/client';

async function main() {
  // 1. Delete P7 test farmhouses (bookings/payments first — Restrict relations)
  const p7 = await prisma.farmhouse.findMany({
    where: { slug: { startsWith: 'p7-conc' } },
    select: { id: true, slug: true },
  });
  for (const f of p7) {
    const bookings = await prisma.booking.findMany({
      where: { farmhouseId: f.id },
      select: { id: true },
    });
    const ids = bookings.map((b) => b.id);
    await prisma.paymentTransaction.deleteMany({ where: { bookingId: { in: ids } } });
    await prisma.refund.deleteMany({ where: { bookingId: { in: ids } } });
    await prisma.paymentOrder.deleteMany({ where: { bookingId: { in: ids } } });
    await prisma.notificationOutbox.deleteMany({ where: { bookingId: { in: ids } } });
    await prisma.booking.deleteMany({ where: { farmhouseId: f.id } });
    await prisma.farmhouse.delete({ where: { id: f.id } }); // cascades holds, rules, media, amenities, blocks
    console.log('deleted', f.slug);
  }

  // 2. Rename Romeo -> Roamio on existing farmhouses (proper brand names)
  const renames: Array<[string, string, string]> = [
    ['romeo-valley-retreat', 'roamio-valley-retreat', 'Roamio Valley Retreat'],
    ['romeo-riverside-manor', 'roamio-riverside-manor', 'Roamio Riverside Manor'],
    ['romeo-pine-villa', 'roamio-pine-villa', 'Roamio Pine Villa'],
  ];
  for (const [oldSlug, newSlug, name] of renames) {
    const existing = await prisma.farmhouse.findUnique({ where: { slug: newSlug } });
    if (existing) continue;
    await prisma.farmhouse.update({
      where: { slug: oldSlug },
      data: { slug: newSlug, name },
    });
    console.log('renamed', oldSlug, '->', newSlug);
  }

  // 3. Chhatrapati Sambhajinagar location + 3 new farmhouses
  const sambhajinagar = await prisma.location.upsert({
    where: { slug: 'chhatrapati-sambhajinagar-maharashtra' },
    update: {},
    create: {
      name: 'Chhatrapati Sambhajinagar',
      slug: 'chhatrapati-sambhajinagar-maharashtra',
      state: 'Maharashtra',
    },
  });

  const farmhouses = [
    {
      name: 'Kasturi',
      slug: 'kasturi',
      description: 'A serene farmhouse retreat in Chhatrapati Sambhajinagar with lush gardens, a private pool, and comfortable stay for families and friends.',
      addressLine1: 'Survey 45, Wadi Road',
      pincode: '431001',
      contactPhone: '+919811110001',
      maxGuests: 10,
      baseGuests: 6,
      bedrooms: 3,
      bathrooms: 3,
      basePaise: 900000, // INR 9,000
      weekendPaise: 1300000, // INR 13,000
    },
    {
      name: 'Sukh',
      slug: 'sukh',
      description: 'Spacious farmhouse with open lawns and bonfire courtyard in Chhatrapati Sambhajinagar — ideal for weekend gatherings and celebrations.',
      addressLine1: 'Plot 12, Fule Nagar Road',
      pincode: '431001',
      contactPhone: '+919811110002',
      maxGuests: 14,
      baseGuests: 8,
      bedrooms: 4,
      bathrooms: 4,
      basePaise: 1100000, // INR 11,000
      weekendPaise: 1600000, // INR 16,000
    },
    {
      name: 'Shanti',
      slug: 'shanti',
      description: 'Peaceful countryside farmhouse near Chhatrapati Sambhajinagar with orchard views, indoor games, and a calm ambience for a relaxing getaway.',
      addressLine1: 'Khasra 78, Aurangabad Bypass',
      pincode: '431005',
      contactPhone: '+919811110003',
      maxGuests: 8,
      baseGuests: 5,
      bedrooms: 2,
      bathrooms: 2,
      basePaise: 750000, // INR 7,500
      weekendPaise: 1100000, // INR 11,000
    },
  ];

  for (const fh of farmhouses) {
    const created = await prisma.farmhouse.upsert({
      where: { slug: fh.slug },
      update: {
        name: fh.name,
        description: fh.description,
        city: 'Chhatrapati Sambhajinagar',
        state: 'Maharashtra',
        isActive: true,
        isPublished: true,
      },
      create: {
        name: fh.name,
        slug: fh.slug,
        description: fh.description,
        locationId: sambhajinagar.id,
        addressLine1: fh.addressLine1,
        city: 'Chhatrapati Sambhajinagar',
        state: 'Maharashtra',
        pincode: fh.pincode,
        contactPhone: fh.contactPhone,
        timezone: 'Asia/Kolkata',
        bookingMode: BookingMode.INSTANT,
        maxGuests: fh.maxGuests,
        baseGuests: fh.baseGuests,
        bedrooms: fh.bedrooms,
        bathrooms: fh.bathrooms,
        minNights: 1,
        isActive: true,
        isPublished: true,
      },
    });

    const ruleCount = await prisma.priceRule.count({ where: { farmhouseId: created.id } });
    if (ruleCount === 0) {
      await prisma.priceRule.createMany({
        data: [
          {
            farmhouseId: created.id,
            name: 'Base Weekday Rate',
            ruleType: PriceRuleType.BASE,
            amountPaise: fh.basePaise,
            priority: 1,
          },
          {
            farmhouseId: created.id,
            name: 'Weekend Rate (Fri-Sun)',
            ruleType: PriceRuleType.WEEKEND,
            amountPaise: fh.weekendPaise,
            daysOfWeek: [5, 6, 0],
            priority: 10,
          },
        ],
      });
    }
    console.log('upserted', fh.slug);
  }

  const all = await prisma.farmhouse.findMany({
    select: { name: true, slug: true, city: true, isPublished: true },
    orderBy: { name: 'asc' },
  });
  console.log(JSON.stringify(all, null, 1));
}

main().finally(() => prisma.$disconnect());
