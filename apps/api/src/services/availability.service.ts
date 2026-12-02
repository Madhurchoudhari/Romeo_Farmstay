import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AvailabilityStatus,
  UnavailableReason,
  type NearbySuggestion,
} from '@romeo/shared';
import {
  addDaysIso,
  diffDaysIso,
  formatUtcDateIso,
  getLocalTodayIso,
} from '../lib/date.js';
import { badRequest, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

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
        AND stay_range && daterange(${checkIn}::date, ${checkOut}::date, '[)')
      UNION ALL
      SELECT 'HOLD' AS source FROM inventory_holds
      WHERE farmhouse_id = ${farmhouseId}::uuid
        AND status = 'ACTIVE'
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
        AND stay_range && daterange(${windowStart}::date, ${windowEnd}::date, '[)')
      UNION ALL
      SELECT farmhouse_id, 'HOLD'::text AS source, check_in, check_out
      FROM inventory_holds
      WHERE farmhouse_id = ANY(${farmhouseIds}::uuid[])
        AND status = 'ACTIVE'
        AND expires_at > ${now}
        AND stay_range && daterange(${windowStart}::date, ${windowEnd}::date, '[)')
      UNION ALL
      SELECT farmhouse_id, 'BLOCK'::text AS source, check_in, check_out
      FROM date_blocks
      WHERE farmhouse_id = ANY(${farmhouseIds}::uuid[])
        AND stay_range && daterange(${windowStart}::date, ${windowEnd}::date, '[)')
    `;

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
      if (!conflict) {
        result.set(fh.id, {
          status: AvailabilityStatus.AVAILABLE,
          reason: null,
          suggestion: null,
        });
        continue;
      }

      const reason =
        conflict.source === 'BLOCK' ? UnavailableReason.BLOCKED : UnavailableReason.BOOKED;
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
