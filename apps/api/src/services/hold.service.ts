import { BookingKind, HoldStatus } from '@prisma/client';
import {
  ErrorCode,
  SETTING_KEYS,
  type CreateHoldV2Input,
} from '@romeo/shared';
import { env } from '../config/env.js';
import { addDaysIso, toUtcDate } from '../lib/date.js';
import { badRequest, conflict } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from './audit.service.js';
import { AvailabilityService } from './availability.service.js';
import { DayUseService } from './dayUse.service.js';
import { PricingService } from './pricing.service.js';
import { SettingsService } from './settings.service.js';

export class HoldService {
  /**
   * Creates an inventory hold inside a single DB transaction:
   * 1. Checks idempotencyKey first (returns existing hold if already created).
   * 2. Re-checks availability (bookings, unexpired holds, date blocks, rules).
   * 3. Re-calculates the quote snapshot.
   * 4. Inserts the hold; PostgreSQL EXCLUDE constraint is the final concurrency guard.
   */
  static async createHold(
    input: CreateHoldV2Input,
    userId: string | null,
    meta: { ipAddress: string; correlationId?: string }
  ) {
    if (input.idempotencyKey) {
      const existing = await prisma.inventoryHold.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        return existing;
      }
    }

    const bookingKind = input.bookingKind ?? BookingKind.OVERNIGHT;
    const slotUsages = input.slotUsages ?? [];

    // For pure day-use bookings derive the stored date span from the usages
    // (check_out must be > check_in; the span is informational only since
    // booking_kind = DAY_USE excludes it from night-range conflicts).
    let effectiveCheckIn = input.checkIn;
    let effectiveCheckOut = input.checkOut;
    if (bookingKind === BookingKind.DAY_USE) {
      if (slotUsages.length === 0) {
        throw badRequest('Day-use booking requires at least one slot selection');
      }
      const dates = slotUsages.map((u) => u.date).sort();
      effectiveCheckIn = dates[0]!;
      effectiveCheckOut = addDaysIso(dates[dates.length - 1]!, 1);
    }

    const holdTtlMinutes = await SettingsService.getSetting<number>(
      SETTING_KEYS.HOLD_TTL_MINUTES,
      env.DEFAULT_HOLD_TTL_MINUTES,
      input.farmhouseId
    );
    const now = new Date();
    const expiresAt = new Date(now.getTime() + holdTtlMinutes * 60 * 1000);

    try {
      return await prisma.$transaction(async (tx) => {
        if (input.idempotencyKey) {
          const existingInTx = await tx.inventoryHold.findUnique({
            where: { idempotencyKey: input.idempotencyKey },
          });
          if (existingInTx) {
            return existingInTx;
          }
        }

        // Mark any expired ACTIVE holds on this farmhouse as EXPIRED before inserting
        // so the EXCLUDE constraint (WHERE status = 'ACTIVE') does not block on stale rows
        await tx.inventoryHold.updateMany({
          where: {
            farmhouseId: input.farmhouseId,
            status: HoldStatus.ACTIVE,
            expiresAt: { lte: now },
          },
          data: { status: HoldStatus.EXPIRED },
        });

        if (bookingKind === BookingKind.DAY_USE) {
          // Capacity check for day-use (night-range rules don't apply)
          const fh = await tx.farmhouse.findUnique({
            where: { id: input.farmhouseId },
            select: {
              isActive: true,
              maxGuests: true,
              baseGuests: true,
              allowExtraGuests: true,
              extraGuestLimit: true,
            },
          });
          if (!fh || !fh.isActive) {
            throw conflict('Farmhouse is not available', ErrorCode.DATE_CONFLICT);
          }
          const totalCap =
            fh.maxGuests + (fh.allowExtraGuests ? fh.extraGuestLimit : 0);
          if (input.guestCount > totalCap) {
            throw badRequest(`Guest count exceeds maximum capacity (${totalCap})`);
          }

          const slotCheck = await DayUseService.checkSlotUsagesAvailability(
            input.farmhouseId,
            slotUsages,
            tx,
            now
          );
          if (!slotCheck.available) {
            throw conflict(
              `Selected slot is no longer available (${slotCheck.reason ?? 'CONFLICT'})`,
              ErrorCode.DATE_CONFLICT
            );
          }
        } else {
          const availability = await AvailabilityService.checkFarmhouseAvailability(
            input.farmhouseId,
            effectiveCheckIn,
            effectiveCheckOut,
            input.guestCount,
            tx,
            now
          );

          if (!availability.available) {
            throw conflict(
              `Dates are no longer available (${availability.unavailableReason ?? 'CONFLICT'})`,
              ErrorCode.DATE_CONFLICT
            );
          }

          if (slotUsages.length > 0) {
            const slotCheck = await DayUseService.checkSlotUsagesAvailability(
              input.farmhouseId,
              slotUsages,
              tx,
              now
            );
            if (!slotCheck.available) {
              throw conflict(
                `Selected slot is no longer available (${slotCheck.reason ?? 'CONFLICT'})`,
                ErrorCode.DATE_CONFLICT
              );
            }
          }
        }

        const quote = await PricingService.calculateQuote(
          {
            farmhouseId: input.farmhouseId,
            checkIn: effectiveCheckIn,
            checkOut: effectiveCheckOut,
            guestCount: input.guestCount,
            couponCode: input.couponCode,
            addOnIds: input.addOnIds,
            bookingKind,
            slotUsages,
          },
          tx,
          now
        );

        const hold = await tx.inventoryHold.create({
          data: {
            farmhouseId: input.farmhouseId,
            userId,
            checkIn: toUtcDate(effectiveCheckIn),
            checkOut: toUtcDate(effectiveCheckOut),
            guestCount: input.guestCount,
            bookingKind,
            status: HoldStatus.ACTIVE,
            expiresAt,
            idempotencyKey: input.idempotencyKey ?? null,
            quoteSnapshot: JSON.parse(JSON.stringify(quote)) as object,
          },
        });

        if (slotUsages.length > 0) {
          await tx.slotUsage.createMany({
            data: slotUsages.map((u) => ({
              slotId: u.slotId,
              usageDate: toUtcDate(u.date),
              holdId: hold.id,
            })),
          });
        }

        await recordAuditLog(
          {
            actorId: userId,
            action: 'INVENTORY_HOLD_CREATED',
            entityType: 'inventory_hold',
            entityId: hold.id,
            afterState: hold,
            ipAddress: meta.ipAddress,
            correlationId: meta.correlationId,
          },
          tx
        );

        return hold;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('23P01') ||
        msg.includes('40P01') ||
        msg.includes('exclusion constraint') ||
        msg.includes('no_overlapping_active_holds')
      ) {
        throw conflict('Dates are no longer available', ErrorCode.DATE_CONFLICT);
      }
      if (msg.includes('P2002') && input.idempotencyKey) {
        const existing = await prisma.inventoryHold.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existing) return existing;
      }
      throw err;
    }
  }

  /**
   * Safely expires stale ACTIVE holds whose expires_at <= now.
   */
  static async expireStaleHolds(now: Date = new Date()): Promise<number> {
    const result = await prisma.inventoryHold.updateMany({
      where: {
        status: HoldStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      data: { status: HoldStatus.EXPIRED },
    });
    return result.count;
  }
}
