import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AvailabilityStatus,
  UnavailableReason,
  type FarmhouseCalendar,
  type FarmhouseCalendarDayStatus,
  type NearbySuggestion,
} from '@romeo/shared';
import {
  addDaysIso,
  diffDaysIso,
  formatUtcDateIso,
  getLocalTodayIso,
  toUtcDate,
} from '../lib/date.js';
import { badRequest, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  blockInterval,
  DayUseService,
  intervalsOverlap,
  slotUsageInterval,
  stayInterval,
} from './dayUse.service.js';

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface FarmhouseAvailabilityInput {
  id: string;
  timezone: string;
  minNights: number;
  maxNights: number;
  bookingHorizonDays: number;
  maxGuests: number;
  baseGuests: number | null;
  allowExtraGuests: boolean;
  extraGuestLimit: number;
  isActive: boolean;
  checkInTime: string;
  checkOutTime: string;
}

export interface AvailabilityCheckResult {
  available: boolean;
  unavailableReason: UnavailableReason | null;
  nights: number;
  extraGuests: number;
  conflictingType: 'BOOKING' | 'HOLD' | 'BLOCK' | null;
}

interface BlockingIntervalRow {
  farmhouse_id: string;
  source: 'BOOKING' | 'HOLD' | 'BLOCK';
  check_in: Date;
  check_out: Date;
}

export function validateDateRangeBasic(checkIn: string, checkOut: string): number {
  const nights = diffDaysIso(checkIn, checkOut);
  if (nights <= 0) {
    throw badRequest('check_out must be after check_in', {
      check_out: ['check_out must be strictly after check_in'],
    });
  }
  return nights;
}

export class AvailabilityService {
  /**
   * Single source of truth for checking whether a single farmhouse is free for [checkIn, checkOut).
   */
  static async checkFarmhouseAvailability(
    farmhouseId: string,
    checkIn: string,
    checkOut: string,
    guestCount: number,
    db: DbClient = prisma,
    now: Date = new Date()
  ): Promise<AvailabilityCheckResult> {
    const nights = validateDateRangeBasic(checkIn, checkOut);

    const farmhouse = await db.farmhouse.findUnique({
      where: { id: farmhouseId },
      select: {
        id: true,
        timezone: true,
        minNights: true,
        maxNights: true,
        bookingHorizonDays: true,
        maxGuests: true,
        baseGuests: true,
        allowExtraGuests: true,
        extraGuestLimit: true,
        isActive: true,
        checkInTime: true,
        checkOutTime: true,
      },
    });

    if (!farmhouse || !farmhouse.isActive) {
      throw notFound('Farmhouse not found or inactive');
    }

    const ruleReason = this.checkStaticRules(farmhouse, checkIn, checkOut, nights, guestCount, now);
    const baseCap = farmhouse.baseGuests ?? farmhouse.maxGuests;
    const extraGuests = Math.max(0, guestCount - baseCap);

    if (ruleReason !== null) {
      return {
        available: false,
        unavailableReason: ruleReason,
        nights,
        extraGuests,
        conflictingType: null,
      };
    }

    const conflicts = await db.$queryRaw<Array<{ source: 'BOOKING' | 'HOLD' | 'BLOCK' }>>`
      SELECT 'BOOKING' AS source FROM bookings
      WHERE farmhouse_id = ${farmhouseId}::uuid
        AND booking_state IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN')
        AND booking_kind = 'OVERNIGHT'
        AND stay_range && daterange(${checkIn}::date, ${checkOut}::date, '[)')
      UNION ALL
      SELECT 'HOLD' AS source FROM inventory_holds
      WHERE farmhouse_id = ${farmhouseId}::uuid
        AND status = 'ACTIVE'
        AND booking_kind = 'OVERNIGHT'
        AND expires_at > ${now}
        AND stay_range && daterange(${checkIn}::date, ${checkOut}::date, '[)')
      UNION ALL
      SELECT 'BLOCK' AS source FROM date_blocks
      WHERE farmhouse_id = ${farmhouseId}::uuid
        AND stay_range && daterange(${checkIn}::date, ${checkOut}::date, '[)')
      LIMIT 1
    `;

    const firstConflict = conflicts[0];
    if (firstConflict) {
      const reason =
        firstConflict.source === 'BLOCK' ? UnavailableReason.BLOCKED : UnavailableReason.BOOKED;
      return {
        available: false,
        unavailableReason: reason,
        nights,
        extraGuests,
        conflictingType: firstConflict.source,
      };
    }

    // Day-use slot usages also occupy the property — an overnight stay must not
    // overlap a booked slot's time window.
    const slotConflict = await DayUseService.checkStayAgainstSlotUsages(
      farmhouseId,
      checkIn,
      checkOut,
      farmhouse.checkInTime,
      farmhouse.checkOutTime,
      db,
      now
    );
    if (slotConflict) {
      return {
        available: false,
        unavailableReason: UnavailableReason.BOOKED,
        nights,
        extraGuests,
        conflictingType: 'BOOKING',
      };
    }

    return {
      available: true,
      unavailableReason: null,
      nights,
      extraGuests,
      conflictingType: null,
    };
  }

  /**
   * Batched availability + nearby-date suggestion engine for Smart Search (SRS Section 15).
   * Executes ONE SQL query across all candidate farmhouses.
   */
  static async evaluateBatchAvailability(
    farmhouses: FarmhouseAvailabilityInput[],
    checkIn: string,
    checkOut: string,
    guestCount: number,
    windowDays: number,
    allowShorterStay: boolean,
    now: Date = new Date()
  ): Promise<
    Map<
      string,
      {
        status: AvailabilityStatus;
        reason: UnavailableReason | null;
        suggestion: NearbySuggestion | null;
      }
    >
  > {
    const result = new Map<
      string,
      {
        status: AvailabilityStatus;
        reason: UnavailableReason | null;
        suggestion: NearbySuggestion | null;
      }
    >();

    if (farmhouses.length === 0) {
      return result;
    }

    const nights = validateDateRangeBasic(checkIn, checkOut);
    const windowStart = addDaysIso(checkIn, -windowDays);
    const windowEnd = addDaysIso(checkOut, windowDays);
    const farmhouseIds = farmhouses.map((f) => f.id);

    // Single batched query for all bookings, unexpired holds, and date blocks in the search window
    const rows = await prisma.$queryRaw<BlockingIntervalRow[]>`
      SELECT farmhouse_id, 'BOOKING'::text AS source, check_in, check_out
      FROM bookings
      WHERE farmhouse_id = ANY(${farmhouseIds}::uuid[])
        AND booking_state IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN')
        AND booking_kind = 'OVERNIGHT'
        AND stay_range && daterange(${windowStart}::date, ${windowEnd}::date, '[)')
      UNION ALL
      SELECT farmhouse_id, 'HOLD'::text AS source, check_in, check_out
      FROM inventory_holds
      WHERE farmhouse_id = ANY(${farmhouseIds}::uuid[])
        AND status = 'ACTIVE'
        AND booking_kind = 'OVERNIGHT'
        AND expires_at > ${now}
        AND stay_range && daterange(${windowStart}::date, ${windowEnd}::date, '[)')
      UNION ALL
      SELECT farmhouse_id, 'BLOCK'::text AS source, check_in, check_out
      FROM date_blocks
      WHERE farmhouse_id = ANY(${farmhouseIds}::uuid[])
        AND stay_range && daterange(${windowStart}::date, ${windowEnd}::date, '[)')
    `;

    // Day-use slot usages also occupy the property; fetch them with slot times
    // so interval overlap can be computed per farmhouse.
    const slotUsageRows = await prisma.slotUsage.findMany({
      where: {
        slot: { farmhouseId: { in: farmhouseIds } },
        usageDate: {
          gte: toUtcDate(addDaysIso(windowStart, -1)),
          lt: toUtcDate(addDaysIso(windowEnd, 1)),
        },
        OR: [
          { booking: { bookingState: { in: ['HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN'] } } },
          { hold: { status: 'ACTIVE', expiresAt: { gt: now } } },
        ],
      },
      include: {
        slot: { select: { farmhouseId: true, startTime: true, endTime: true } },
      },
    });

    const intervalsByFarmhouse = new Map<
      string,
      Array<{ source: 'BOOKING' | 'HOLD' | 'BLOCK'; checkIn: string; checkOut: string }>
    >();

    for (const row of rows) {
      const list = intervalsByFarmhouse.get(row.farmhouse_id) ?? [];
      list.push({
        source: row.source,
        checkIn: formatUtcDateIso(row.check_in),
        checkOut: formatUtcDateIso(row.check_out),
      });
      intervalsByFarmhouse.set(row.farmhouse_id, list);
    }

    const slotIntervalsByFarmhouse = new Map<string, Array<[number, number]>>();
    for (const su of slotUsageRows) {
      const iv = slotUsageInterval(
        formatUtcDateIso(su.usageDate),
        su.slot.startTime,
        su.slot.endTime
      );
      const list = slotIntervalsByFarmhouse.get(su.slot.farmhouseId) ?? [];
      list.push(iv);
      slotIntervalsByFarmhouse.set(su.slot.farmhouseId, list);
    }

    for (const fh of farmhouses) {
      const staticReason = this.checkStaticRules(fh, checkIn, checkOut, nights, guestCount, now);
      const intervals = intervalsByFarmhouse.get(fh.id) ?? [];

      if (staticReason !== null) {
        // Capacity or horizon failures cannot be solved by shifting dates (except MIN_STAY/MAX_STAY if shorter stay allowed, or date-bound)
        const suggestion =
          staticReason === UnavailableReason.CAPACITY || staticReason === UnavailableReason.HORIZON
            ? null
            : this.findBestSuggestion(fh, intervals, checkIn, nights, windowDays, allowShorterStay, now);
        result.set(fh.id, {
          status: AvailabilityStatus.UNAVAILABLE,
          reason: staticReason,
          suggestion,
        });
        continue;
      }

      const conflict = intervals.find((iv) => iv.checkIn < checkOut && iv.checkOut > checkIn);
      const stayIv = stayInterval(checkIn, checkOut, fh.checkInTime, fh.checkOutTime);
      const slotConflict = (slotIntervalsByFarmhouse.get(fh.id) ?? []).some((iv) =>
        intervalsOverlap(stayIv, iv)
      );
      if (!conflict && !slotConflict) {
        result.set(fh.id, {
          status: AvailabilityStatus.AVAILABLE,
          reason: null,
          suggestion: null,
        });
        continue;
      }

      const reason =
        conflict?.source === 'BLOCK' ? UnavailableReason.BLOCKED : UnavailableReason.BOOKED;
      const suggestion = this.findBestSuggestion(
        fh,
        intervals,
        checkIn,
        nights,
        windowDays,
        allowShorterStay,
        now
      );

      result.set(fh.id, {
        status: AvailabilityStatus.UNAVAILABLE,
        reason,
        suggestion,
      });
    }

    return result;
  }

  /**
   * Per-date availability calendar for the public farmhouse detail page.
   * Returns one entry per night-date in [from, to] (inclusive), clamped to
   * today..today+bookingHorizonDays in the farmhouse's local timezone.
   */
  static async getCalendar(
    farmhouseId: string,
    from?: string,
    to?: string,
    now: Date = new Date()
  ): Promise<FarmhouseCalendar> {
    const farmhouse = await prisma.farmhouse.findUnique({
      where: { id: farmhouseId },
      select: {
        id: true,
        timezone: true,
        bookingHorizonDays: true,
        isActive: true,
        isPublished: true,
        checkInTime: true,
        checkOutTime: true,
      },
    });

    if (!farmhouse || !farmhouse.isActive || !farmhouse.isPublished) {
      throw notFound('Farmhouse not found');
    }

    const today = getLocalTodayIso(farmhouse.timezone, now);
    const horizonEnd = addDaysIso(today, farmhouse.bookingHorizonDays);
    const rangeStart = from && from > today ? from : today;
    const requestedEnd = to ?? addDaysIso(rangeStart, 62);
    const rangeEnd = requestedEnd < horizonEnd ? requestedEnd : horizonEnd;

    if (rangeStart > rangeEnd) {
      return { from: rangeStart, to: rangeStart, days: [] };
    }

    // Fetch all blocking intervals overlapping the display range.
    // DAY_USE bookings/holds are excluded from night-range checks — their
    // occupancy is represented by slot_usages below.
    const spillStart = addDaysIso(rangeStart, -1);
    const spillEnd = addDaysIso(rangeEnd, 1);
    const [rows, slotDefs, usageRows] = await Promise.all([
      prisma.$queryRaw<BlockingIntervalRow[]>`
        SELECT farmhouse_id, 'BOOKING'::text AS source, check_in, check_out
        FROM bookings
        WHERE farmhouse_id = ${farmhouseId}::uuid
          AND booking_state IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN')
          AND booking_kind = 'OVERNIGHT'
          AND stay_range && daterange(${rangeStart}::date, ${addDaysIso(rangeEnd, 1)}::date, '[)')
        UNION ALL
        SELECT farmhouse_id, 'HOLD'::text AS source, check_in, check_out
        FROM inventory_holds
        WHERE farmhouse_id = ${farmhouseId}::uuid
          AND status = 'ACTIVE'
          AND booking_kind = 'OVERNIGHT'
          AND expires_at > ${now}
          AND stay_range && daterange(${rangeStart}::date, ${addDaysIso(rangeEnd, 1)}::date, '[)')
        UNION ALL
        SELECT farmhouse_id, 'BLOCK'::text AS source, check_in, check_out
        FROM date_blocks
        WHERE farmhouse_id = ${farmhouseId}::uuid
          AND stay_range && daterange(${rangeStart}::date, ${addDaysIso(rangeEnd, 1)}::date, '[)')
      `,
      prisma.dayUseSlot.findMany({
        where: { farmhouseId, isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.slotUsage.findMany({
        where: {
          slot: { farmhouseId },
          usageDate: { gte: toUtcDate(spillStart), lt: toUtcDate(spillEnd) },
          OR: [
            { booking: { bookingState: { in: ['HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN'] } } },
            { hold: { status: 'ACTIVE', expiresAt: { gt: now } } },
          ],
        },
        include: { slot: { select: { id: true, startTime: true, endTime: true } } },
      }),
    ]);

    const { checkInTime, checkOutTime } = farmhouse;

    // Occupancy intervals in absolute minutes
    const bookedIntervals: Array<[number, number]> = [];
    const blockedIntervals: Array<[number, number]> = [];
    const slotIntervals: Array<{ slotId: string; date: string; interval: [number, number] }> = [];

    for (const row of rows) {
      const ci = formatUtcDateIso(row.check_in);
      const co = formatUtcDateIso(row.check_out);
      const iv =
        row.source === 'BLOCK'
          ? blockInterval(ci, co)
          : stayInterval(ci, co, checkInTime, checkOutTime);
      (row.source === 'BLOCK' ? blockedIntervals : bookedIntervals).push(iv);
    }
    for (const u of usageRows) {
      const date = formatUtcDateIso(u.usageDate);
      slotIntervals.push({
        slotId: u.slot.id,
        date,
        interval: slotUsageInterval(date, u.slot.startTime, u.slot.endTime),
      });
      bookedIntervals.push(slotUsageInterval(date, u.slot.startTime, u.slot.endTime));
    }

    const overlaps = (iv: [number, number], list: Array<[number, number]>) =>
      list.some((o) => intervalsOverlap(iv, o));

    const days: FarmhouseCalendar['days'] = [];
    for (let d = rangeStart; d <= rangeEnd; d = addDaysIso(d, 1)) {
      if (d < today) {
        days.push({ date: d, status: 'past' });
        continue;
      }
      // A night starting on d occupies [d@checkInTime, (d+1)@checkOutTime)
      const dayIv = stayInterval(d, addDaysIso(d, 1), checkInTime, checkOutTime);
      const status: FarmhouseCalendarDayStatus = overlaps(dayIv, bookedIntervals)
        ? 'booked'
        : overlaps(dayIv, blockedIntervals)
          ? 'blocked'
          : 'available';

      const entry: FarmhouseCalendar['days'][number] = { date: d, status };
      if (slotDefs.length > 0) {
        entry.slots = slotDefs.map((s) => {
          const slotIv = slotUsageInterval(d, s.startTime, s.endTime);
          const ownUsage = slotIntervals.find(
            (si) => si.slotId === s.id && si.date === d
          );
          let slotStatus: FarmhouseCalendarDayStatus;
          if (ownUsage) {
            slotStatus = 'booked';
          } else if (overlaps(slotIv, bookedIntervals) || overlaps(slotIv, blockedIntervals)) {
            slotStatus = 'blocked';
          } else {
            slotStatus = 'available';
          }
          return {
            slotId: s.id,
            name: s.name,
            startTime: s.startTime,
            endTime: s.endTime,
            pricePaise: s.pricePaise,
            status: slotStatus,
          };
        });
      }
      days.push(entry);
    }

    return { from: rangeStart, to: rangeEnd, days };
  }

  private static checkStaticRules(
    fh: FarmhouseAvailabilityInput,
    checkIn: string,
    checkOut: string,
    nights: number,
    guestCount: number,
    now: Date
  ): UnavailableReason | null {
    const totalCapacity = fh.maxGuests + (fh.allowExtraGuests ? fh.extraGuestLimit : 0);
    if (guestCount > totalCapacity) {
      return UnavailableReason.CAPACITY;
    }

    const localToday = getLocalTodayIso(fh.timezone, now);
    if (checkIn < localToday) {
      return UnavailableReason.HORIZON;
    }

    const maxHorizonDate = addDaysIso(localToday, fh.bookingHorizonDays);
    if (checkOut > maxHorizonDate) {
      return UnavailableReason.HORIZON;
    }

    if (nights < fh.minNights) {
      return UnavailableReason.MIN_STAY;
    }

    if (nights > fh.maxNights) {
      return UnavailableReason.MAX_STAY;
    }

    return null;
  }

  private static findBestSuggestion(
    fh: FarmhouseAvailabilityInput,
    intervals: Array<{ checkIn: string; checkOut: string }>,
    requestedCheckIn: string,
    requestedNights: number,
    windowDays: number,
    allowShorterStay: boolean,
    now: Date
  ): NearbySuggestion | null {
    const localToday = getLocalTodayIso(fh.timezone, now);
    const maxHorizonDate = addDaysIso(localToday, fh.bookingHorizonDays);

    // Build shift order: +1, -1, +2, -2, ..., +windowDays, -windowDays (0 for shorter stay only)
    const shifts: number[] = [];
    for (let d = 1; d <= windowDays; d += 1) {
      shifts.push(d, -d);
    }

    const minCandidateNights = allowShorterStay
      ? Math.max(fh.minNights, 1)
      : Math.max(requestedNights, fh.minNights);
    const maxCandidateNights = Math.min(requestedNights, fh.maxNights);

    // Prefer full requested nights first, then shorter if allowed, and smallest |shift_days|
    for (let candidateNights = maxCandidateNights; candidateNights >= minCandidateNights; candidateNights -= 1) {
      const candidateShifts = candidateNights < requestedNights ? [0, ...shifts] : shifts;
      for (const shift of candidateShifts) {
        const candIn = addDaysIso(requestedCheckIn, shift);
        const candOut = addDaysIso(candIn, candidateNights);

        if (candIn < localToday || candOut > maxHorizonDate) {
          continue;
        }
        if (candidateNights < fh.minNights || candidateNights > fh.maxNights) {
          continue;
        }

        const hasConflict = intervals.some((iv) => iv.checkIn < candOut && iv.checkOut > candIn);
        if (!hasConflict) {
          return {
            check_in: candIn,
            check_out: candOut,
            nights: candidateNights,
            shift_days: shift,
          };
        }
      }
    }

    return null;
  }
}
