import type { Prisma, PrismaClient } from '@prisma/client';
import {
  BookingKind,
  ErrorCode,
  type CreateDayUseSlotInput,
  type SlotUsageInput,
  type UpdateDayUseSlotInput,
} from '@romeo/shared';
import { addDaysIso, formatUtcDateIso, getLocalTodayIso, toUtcDate } from '../lib/date.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import type { AuthContext } from '../types/express.js';
import { recordAuditLog } from './audit.service.js';
import { TenantScopeService } from './tenantAccess.service.js';

type DbClient = PrismaClient | Prisma.TransactionClient;

const ACTIVE_BOOKING_STATES = [
  'HOLD',
  'PENDING_PAYMENT',
  'REQUESTED',
  'APPROVED',
  'CONFIRMED',
  'CHECKED_IN',
] as const;

/** Minutes since epoch-day for an ISO date (days * 1440). */
function dayOrdinal(iso: string): number {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function hhmmToMin(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Absolute minute interval [start, end) for a slot usage on a date. Overnight slots (end <= start) spill into the next day. */
export function slotUsageInterval(dateIso: string, startTime: string, endTime: string): [number, number] {
  const base = dayOrdinal(dateIso) * 1440;
  const s = hhmmToMin(startTime);
  let e = hhmmToMin(endTime);
  if (e <= s) e += 1440;
  return [base + s, base + e];
}

/** Absolute minute interval a farmhouse is occupied by an overnight stay [checkIn@checkInTime, checkOut@checkOutTime). */
export function stayInterval(
  checkInIso: string,
  checkOutIso: string,
  checkInTime: string,
  checkOutTime: string
): [number, number] {
  return [
    dayOrdinal(checkInIso) * 1440 + hhmmToMin(checkInTime),
    dayOrdinal(checkOutIso) * 1440 + hhmmToMin(checkOutTime),
  ];
}

/** Date-block occupies nights [checkIn, checkOut) — i.e. [checkIn 00:00, checkOut 00:00). */
export function blockInterval(checkInIso: string, checkOutIso: string): [number, number] {
  return [dayOrdinal(checkInIso) * 1440, dayOrdinal(checkOutIso) * 1440];
}

export function intervalsOverlap(a: [number, number], b: [number, number]): boolean {
  return a[0] < b[1] && b[0] < a[1];
}

export interface SlotUsageConflictResult {
  available: boolean;
  reason: 'SLOT_NOT_FOUND' | 'SLOT_INACTIVE' | 'DATE_PAST' | 'HORIZON' | 'BOOKED' | 'BLOCKED' | null;
}

export class DayUseService {
  // ---------- Admin CRUD ----------

  static async listSlots(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    return prisma.dayUseSlot.findMany({
      where: { farmhouseId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  static async createSlot(
    farmhouseId: string,
    input: CreateDayUseSlotInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    this.assertValidTimes(input.startTime, input.endTime);

    const slot = await prisma.dayUseSlot.create({
      data: {
        farmhouseId,
        name: input.name,
        startTime: input.startTime,
        endTime: input.endTime,
        pricePaise: input.pricePaise,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });

    await recordAuditLog(
      {
        actorId: auth.userId,
        action: 'DAY_USE_SLOT_CREATED',
        entityType: 'day_use_slot',
        entityId: slot.id,
        afterState: slot,
        ipAddress: auth.ipAddress,
        correlationId,
      },
      prisma
    );
    return slot;
  }

  static async updateSlot(
    farmhouseId: string,
    slotId: string,
    input: UpdateDayUseSlotInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    const existing = await prisma.dayUseSlot.findFirst({
      where: { id: slotId, farmhouseId },
    });
    if (!existing) throw notFound('Day-use slot not found');

    const startTime = input.startTime ?? existing.startTime;
    const endTime = input.endTime ?? existing.endTime;
    this.assertValidTimes(startTime, endTime);

    const updated = await prisma.dayUseSlot.update({
      where: { id: slotId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        startTime,
        endTime,
        ...(input.pricePaise !== undefined ? { pricePaise: input.pricePaise } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });

    await recordAuditLog(
      {
        actorId: auth.userId,
        action: 'DAY_USE_SLOT_UPDATED',
        entityType: 'day_use_slot',
        entityId: slotId,
        beforeState: existing,
        afterState: updated,
        ipAddress: auth.ipAddress,
        correlationId,
      },
      prisma
    );
    return updated;
  }

  static async deleteSlot(
    farmhouseId: string,
    slotId: string,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    const existing = await prisma.dayUseSlot.findFirst({
      where: { id: slotId, farmhouseId },
      include: { usages: { where: { bookingId: { not: null } }, take: 1 } },
    });
    if (!existing) throw notFound('Day-use slot not found');
    if (existing.usages.length > 0) {
      throw conflict('Cannot delete a slot that has bookings. Deactivate it instead.');
    }

    await prisma.dayUseSlot.delete({ where: { id: slotId } });
    await recordAuditLog(
      {
        actorId: auth.userId,
        action: 'DAY_USE_SLOT_DELETED',
        entityType: 'day_use_slot',
        entityId: slotId,
        beforeState: existing,
        ipAddress: auth.ipAddress,
        correlationId,
      },
      prisma
    );
    return { deleted: true };
  }

  private static assertValidTimes(startTime: string, endTime: string) {
    if (startTime === endTime) {
      throw badRequest('Slot start and end time cannot be the same');
    }
  }

  // ---------- Availability ----------

  /**
   * Checks whether the given slot usages can be accommodated on a farmhouse.
   * Conflicts are computed on absolute-minute intervals so overnight slots
   * (e.g. 19:00–09:00) correctly spill into the next morning.
   */
  static async checkSlotUsagesAvailability(
    farmhouseId: string,
    usages: SlotUsageInput[],
    db: DbClient = prisma,
    now: Date = new Date(),
    exclude: { bookingId?: string; holdId?: string } = {}
  ): Promise<SlotUsageConflictResult> {
    if (usages.length === 0) {
      return { available: true, reason: null };
    }

    const farmhouse = await db.farmhouse.findUnique({
      where: { id: farmhouseId },
      select: {
        id: true,
        isActive: true,
        timezone: true,
        bookingHorizonDays: true,
        checkInTime: true,
        checkOutTime: true,
      },
    });
    if (!farmhouse || !farmhouse.isActive) {
      throw notFound('Farmhouse not found or inactive');
    }

    const slotIds = [...new Set(usages.map((u) => u.slotId))];
    const slots = await db.dayUseSlot.findMany({
      where: { id: { in: slotIds }, farmhouseId },
    });
    const slotById = new Map(slots.map((s) => [s.id, s]));

    for (const usage of usages) {
      const slot = slotById.get(usage.slotId);
      if (!slot) return { available: false, reason: 'SLOT_NOT_FOUND' };
      if (!slot.isActive) return { available: false, reason: 'SLOT_INACTIVE' };
    }

    const today = getLocalTodayIso(farmhouse.timezone, now);
    const horizonEnd = addDaysIso(today, farmhouse.bookingHorizonDays);
    for (const usage of usages) {
      if (usage.date < today) return { available: false, reason: 'DATE_PAST' };
      if (usage.date > horizonEnd) return { available: false, reason: 'HORIZON' };
    }

    // Duplicate (slotId, date) inside the same request is a self-conflict
    const seen = new Set<string>();
    for (const usage of usages) {
      const key = `${usage.slotId}:${usage.date}`;
      if (seen.has(key)) return { available: false, reason: 'BOOKED' };
      seen.add(key);
    }

    const candidateIntervals = usages.map((u) => {
      const slot = slotById.get(u.slotId)!;
      return { usage: u, interval: slotUsageInterval(u.date, slot.startTime, slot.endTime) };
    });

    const sortedDates = usages.map((u) => u.date).sort();
    const minDate = sortedDates[0]!;
    const maxDate = sortedDates[sortedDates.length - 1]!;
    const fetchFrom = addDaysIso(minDate, -1);
    const fetchTo = addDaysIso(maxDate, 1);
    const fetchFromDate = toUtcDate(fetchFrom);
    const fetchToDate = toUtcDate(addDaysIso(fetchTo, 1));

    // 1) Other slot usages (bookings + active holds) with time overlap
    const otherUsages = await db.slotUsage.findMany({
      where: {
        usageDate: { gte: fetchFromDate, lt: fetchToDate },
        slot: { farmhouseId },
        ...(exclude.bookingId || exclude.holdId
          ? {
              NOT: {
                OR: [
                  ...(exclude.bookingId ? [{ bookingId: exclude.bookingId }] : []),
                  ...(exclude.holdId ? [{ holdId: exclude.holdId }] : []),
                ],
              },
            }
          : {}),
        OR: [
          { booking: { bookingState: { in: [...ACTIVE_BOOKING_STATES] } } },
          {
            hold: {
              status: 'ACTIVE',
              expiresAt: { gt: now },
              ...(exclude.holdId ? { id: { not: exclude.holdId } } : {}),
            },
          },
        ],
      },
      include: { slot: { select: { startTime: true, endTime: true } } },
    });

    for (const other of otherUsages) {
      const otherInterval = slotUsageInterval(
        formatUtcDateIso(other.usageDate),
        other.slot.startTime,
        other.slot.endTime
      );
      for (const cand of candidateIntervals) {
        if (intervalsOverlap(cand.interval, otherInterval)) {
          return { available: false, reason: 'BOOKED' };
        }
      }
    }

    // 2) Overnight stays, holds and date blocks overlapping the slot intervals
    const stayIntervalCandidates = candidateIntervals.map((c) => c.interval);
    const overlapsAny = (iv: [number, number]) =>
      stayIntervalCandidates.some((c) => intervalsOverlap(c, iv));

    const [bookings, holds, blocks] = await Promise.all([
      db.booking.findMany({
        where: {
          farmhouseId,
          bookingKind: BookingKind.OVERNIGHT,
          bookingState: { in: [...ACTIVE_BOOKING_STATES] },
          checkIn: { lt: fetchToDate },
          checkOut: { gt: fetchFromDate },
          ...(exclude.bookingId ? { id: { not: exclude.bookingId } } : {}),
        },
        select: { checkIn: true, checkOut: true },
      }),
      db.inventoryHold.findMany({
        where: {
          farmhouseId,
          bookingKind: BookingKind.OVERNIGHT,
          status: 'ACTIVE',
          expiresAt: { gt: now },
          checkIn: { lt: fetchToDate },
          checkOut: { gt: fetchFromDate },
          ...(exclude.holdId ? { id: { not: exclude.holdId } } : {}),
        },
        select: { checkIn: true, checkOut: true },
      }),
      db.dateBlock.findMany({
        where: {
          farmhouseId,
          checkIn: { lt: fetchToDate },
          checkOut: { gt: fetchFromDate },
        },
        select: { checkIn: true, checkOut: true, reason: true },
      }),
    ]);

    const { checkInTime, checkOutTime } = farmhouse;
    for (const b of bookings) {
      const iv = stayInterval(formatUtcDateIso(b.checkIn), formatUtcDateIso(b.checkOut), checkInTime, checkOutTime);
      if (overlapsAny(iv)) return { available: false, reason: 'BOOKED' };
    }
    for (const h of holds) {
      const iv = stayInterval(formatUtcDateIso(h.checkIn), formatUtcDateIso(h.checkOut), checkInTime, checkOutTime);
      if (overlapsAny(iv)) return { available: false, reason: 'BOOKED' };
    }
    for (const blk of blocks) {
      const iv = blockInterval(formatUtcDateIso(blk.checkIn), formatUtcDateIso(blk.checkOut));
      if (overlapsAny(iv)) return { available: false, reason: 'BLOCKED' };
    }

    return { available: true, reason: null };
  }

  /**
   * Checks whether an overnight stay [checkIn, checkOut) conflicts with any
   * active slot usage. Used by availability checks for night bookings.
   */
  static async checkStayAgainstSlotUsages(
    farmhouseId: string,
    checkIn: string,
    checkOut: string,
    checkInTime: string,
    checkOutTime: string,
    db: DbClient = prisma,
    now: Date = new Date(),
    exclude: { bookingId?: string; holdId?: string } = {}
  ): Promise<boolean> {
    const stayIv = stayInterval(checkIn, checkOut, checkInTime, checkOutTime);
    // Slot usages on checkOut date morning can overlap; fetch one day of spillover on both sides
    const usages = await db.slotUsage.findMany({
      where: {
        slot: { farmhouseId },
        usageDate: {
          gte: toUtcDate(addDaysIso(checkIn, -1)),
          lt: toUtcDate(addDaysIso(checkOut, 1)),
        },
        ...(exclude.bookingId || exclude.holdId
          ? {
              NOT: {
                OR: [
                  ...(exclude.bookingId ? [{ bookingId: exclude.bookingId }] : []),
                  ...(exclude.holdId ? [{ holdId: exclude.holdId }] : []),
                ],
              },
            }
          : {}),
        OR: [
          { booking: { bookingState: { in: [...ACTIVE_BOOKING_STATES] } } },
          {
            hold: {
              status: 'ACTIVE',
              expiresAt: { gt: now },
              ...(exclude.holdId ? { id: { not: exclude.holdId } } : {}),
            },
          },
        ],
      },
      include: { slot: { select: { startTime: true, endTime: true } } },
    });

    return usages.some((u) =>
      intervalsOverlap(
        stayIv,
        slotUsageInterval(formatUtcDateIso(u.usageDate), u.slot.startTime, u.slot.endTime)
      )
    );
  }
}
