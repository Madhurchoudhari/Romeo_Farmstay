import { BookingMode, BookingState, PaymentState, PriceRuleType } from '@prisma/client';
import { prisma } from '../../apps/api/src/lib/prisma.js';

const FARMHOUSE_COUNT = Number(process.env.LOAD_FARMHOUSE_COUNT ?? 500);
const BOOKINGS_PER_FARMHOUSE = Number(process.env.LOAD_BOOKINGS_PER_FH ?? 100);

async function main() {
  const start = performance.now();
  const suffix = `load_${Date.now().toString(36)}`;
  const customer = await prisma.user.findFirstOrThrow({
    where: { userRoles: { some: { role: { name: 'CUSTOMER' } } } },
  });

  const cities = ['Lonavala', 'Karjat', 'Alibaug', 'Igatpuri', 'Panchgani'];
  const farmhouseIds: string[] = [];

  for (let i = 0; i < FARMHOUSE_COUNT; i++) {
    const city = cities[i % cities.length] ?? 'Lonavala';
    const fh = await prisma.farmhouse.create({
      data: {
        name: `Load Test Villa ${i + 1}`,
        slug: `load-villa-${suffix}-${i + 1}`,
        city,
        state: 'Maharashtra',
        timezone: 'Asia/Kolkata',
        bookingMode: i % 3 === 0 ? BookingMode.REQUEST_TO_BOOK : BookingMode.INSTANT,
        maxGuests: 8 + (i % 8),
        minNights: 1,
        maxNights: 14,
        bookingHorizonDays: 365,
        isActive: true,
        isPublished: true,
        priceRules: {
          create: {
            ruleType: PriceRuleType.BASE,
            name: 'Base',
            amountPaise: (6000 + (i % 10) * 500) * 100,
            priority: 1,
            isActive: true,
          },
        },
      },
      select: { id: true },
    });
    farmhouseIds.push(fh.id);
  }

  const batchSize = 1000;
  let totalInserted = 0;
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
    priceSnapshot: { nights: number };
    policySnapshot: { freeCancellationHoursBeforeCheckIn: number };
  }> = [];

  const baseDate = new Date('2027-01-01T00:00:00.000Z');
  for (let fIdx = 0; fIdx < farmhouseIds.length; fIdx++) {
    const fhId = farmhouseIds[fIdx]!;
    for (let b = 0; b < BOOKINGS_PER_FARMHOUSE; b++) {
      const checkIn = new Date(baseDate.getTime() + b * 3 * 86_400_000);
      const checkOut = new Date(checkIn.getTime() + 2 * 86_400_000);
      bookingRows.push({
        referenceCode: `RF-LD-${fIdx}-${b}-${suffix.slice(-4)}`,
        farmhouseId: fhId,
        customerId: customer.id,
        checkIn,
        checkOut,
        guestCount: 2,
        bookingState: b % 10 === 0 ? BookingState.CANCELLED : BookingState.CONFIRMED,
        paymentState: b % 10 === 0 ? PaymentState.REFUNDED : PaymentState.PAID,
        totalPaise: 1344000,
        amountDueNow: 1344000,
        priceSnapshot: { nights: 2 },
        policySnapshot: { freeCancellationHoursBeforeCheckIn: 48 },
      });

      if (bookingRows.length >= batchSize) {
        await prisma.booking.createMany({ data: bookingRows });
        totalInserted += bookingRows.length;
        bookingRows.length = 0;
      }
    }
  }

  if (bookingRows.length > 0) {
    await prisma.booking.createMany({ data: bookingRows });
    totalInserted += bookingRows.length;
  }

  const elapsedMs = Math.round(performance.now() - start);
  console.log(
    JSON.stringify({
      seededFarmhouses: farmhouseIds.length,
      seededBookings: totalInserted,
      elapsedMs,
    })
  );
  await prisma.$disconnect();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
