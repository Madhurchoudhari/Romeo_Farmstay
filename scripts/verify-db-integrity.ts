import { prisma } from '../apps/api/src/lib/prisma.js';

async function main() {
  const [
    overlappingBookings,
    overlappingHolds,
    capturedWithoutConfirmed,
    orphanActiveHolds,
  ] = await Promise.all([
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM bookings b1
      JOIN bookings b2
        ON b1.farmhouse_id = b2.farmhouse_id
       AND b1.id < b2.id
       AND b1.booking_state IN ('CONFIRMED', 'CHECKED_IN')
       AND b2.booking_state IN ('CONFIRMED', 'CHECKED_IN')
       AND daterange(b1.check_in, b1.check_out, '[)') && daterange(b2.check_in, b2.check_out, '[)')
    `,
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM inventory_holds h1
      JOIN inventory_holds h2
        ON h1.farmhouse_id = h2.farmhouse_id
       AND h1.id < h2.id
       AND h1.status = 'ACTIVE'
       AND h2.status = 'ACTIVE'
       AND daterange(h1.check_in, h1.check_out, '[)') && daterange(h2.check_in, h2.check_out, '[)')
    `,
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM payment_transactions p
      JOIN bookings b ON b.id = p.booking_id
      WHERE p.status = 'CAPTURED'
        AND b.booking_state IN ('DRAFT', 'PENDING_PAYMENT', 'EXPIRED', 'FAILED')
    `,
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM inventory_holds
      WHERE status = 'ACTIVE'
        AND expires_at < NOW() - INTERVAL '10 minutes'
    `,
  ]);

  const report = {
    checkedAt: new Date().toISOString(),
    overlappingConfirmedBookings: Number(overlappingBookings[0]?.count ?? 0n),
    overlappingActiveHolds: Number(overlappingHolds[0]?.count ?? 0n),
    capturedWithoutValidBookingState: Number(capturedWithoutConfirmed[0]?.count ?? 0n),
    staleUnexpiredHoldsOlderThan10m: Number(orphanActiveHolds[0]?.count ?? 0n),
  };

  console.log(JSON.stringify(report, null, 2));
  await prisma.$disconnect();

  const hasViolations =
    report.overlappingConfirmedBookings > 0 ||
    report.overlappingActiveHolds > 0 ||
    report.capturedWithoutValidBookingState > 0;

  if (hasViolations) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
