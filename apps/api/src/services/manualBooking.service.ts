import crypto from 'node:crypto';
import {
  BookingKind,
  BookingMode,
  BookingState,
  PaymentState,
  RoleName,
  type CreateManualBookingInput,
} from '@romeo/shared';
import { addDaysIso } from '../lib/date.js';
import { prisma } from '../lib/prisma.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { TenantScopeService } from './tenantAccess.service.js';
import { DayUseService } from './dayUse.service.js';
import { recordAuditLog } from './audit.service.js';
import type { AuthContext } from '../types/express.js';

const WALKIN_EMAIL = 'walkin@farmstay.local';

function toUtcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

async function ensureCustomerRole(userId: string): Promise<void> {
  const role = await prisma.role.findFirst({
    where: { name: RoleName.CUSTOMER, farmhouseId: null },
    select: { id: true },
  });
  if (!role) return;
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId, roleId: role.id } },
    update: {},
    create: { userId, roleId: role.id },
  });
}

async function resolveCustomer(input: CreateManualBookingInput): Promise<string> {
  const phone = input.customerPhone?.trim() || null;

  if (phone) {
    const existing = await prisma.user.findFirst({ where: { phone } });
    if (existing) {
      await ensureCustomerRole(existing.id);
      return existing.id;
    }
    const created = await prisma.user.create({
      data: {
        phone,
        fullName: input.customerName,
        email: input.customerEmail ?? null,
        isActive: true,
      },
    });
    await ensureCustomerRole(created.id);
    return created.id;
  }

  // Shared placeholder for walk-ins without a phone number
  const placeholder = await prisma.user.findFirst({ where: { email: WALKIN_EMAIL } });
  if (placeholder) {
    await ensureCustomerRole(placeholder.id);
    return placeholder.id;
  }
  const created = await prisma.user.create({
    data: {
      email: WALKIN_EMAIL,
      fullName: 'Walk-in Guest',
      isActive: true,
    },
  });
  await ensureCustomerRole(created.id);
  return created.id;
}

export class ManualBookingService {
  /**
   * Creates a confirmed booking directly (walk-in / phone booking / external
   * channel). The booking occupies the stay range so availability, calendar
   * and superadmin views treat those dates as booked.
   */
  static async create(auth: AuthContext, input: CreateManualBookingInput) {
    TenantScopeService.assertFarmhouseAccess(auth, input.farmhouseId);

    const slotUsages = input.slotUsages ?? [];
    const isDayUse = slotUsages.length > 0;

    let checkInIso: string;
    let checkOutIso: string;
    if (isDayUse) {
      const dates = slotUsages.map((u) => u.date).sort();
      checkInIso = dates[0]!;
      checkOutIso = addDaysIso(dates[dates.length - 1]!, 1);
    } else {
      checkInIso = input.checkIn!;
      checkOutIso = input.checkOut!;
    }

    const checkIn = toUtcDate(checkInIso);
    const checkOut = toUtcDate(checkOutIso);
    if (checkOut <= checkIn) {
      throw badRequest('Check-out date must be after check-in date');
    }

    const farmhouse = await prisma.farmhouse.findUnique({
      where: { id: input.farmhouseId },
      select: { id: true, name: true, isActive: true },
    });
    if (!farmhouse) throw notFound('Farmhouse not found');
    if (!farmhouse.isActive) throw badRequest('Farmhouse is not active');

    if (isDayUse) {
      const slotCheck = await DayUseService.checkSlotUsagesAvailability(
        input.farmhouseId,
        slotUsages
      );
      if (!slotCheck.available) {
        throw conflict(
          `Selected slot is not available (${slotCheck.reason ?? 'CONFLICT'})`
        );
      }
    } else {
      // Date-conflict check for overnight stays (same blocking set as availability service)
      const conflicts = await prisma.$queryRaw<Array<{ source: string }>>`
        SELECT 'BOOKING' AS source FROM bookings
        WHERE farmhouse_id = ${input.farmhouseId}::uuid
          AND booking_state IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN')
          AND booking_kind = 'OVERNIGHT'
          AND stay_range && daterange(${checkInIso}::date, ${checkOutIso}::date, '[)')
        UNION ALL
        SELECT 'HOLD' AS source FROM inventory_holds
        WHERE farmhouse_id = ${input.farmhouseId}::uuid
          AND status = 'ACTIVE'
          AND booking_kind = 'OVERNIGHT'
          AND expires_at > now()
          AND stay_range && daterange(${checkInIso}::date, ${checkOutIso}::date, '[)')
        UNION ALL
        SELECT 'BLOCK' AS source FROM date_blocks
        WHERE farmhouse_id = ${input.farmhouseId}::uuid
          AND stay_range && daterange(${checkInIso}::date, ${checkOutIso}::date, '[)')
        LIMIT 1
      `;
      if (conflicts.length > 0) {
        throw conflict('Selected dates are not available — already booked or blocked');
      }
    }

    const customerId = await resolveCustomer(input);
    const amountPaise = Math.round((input.amountRupees ?? 0) * 100);
    const referenceCode = `RF-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const booking = await prisma.$transaction(async (tx) => {
      const created = await tx.booking.create({
        data: {
          referenceCode,
          farmhouseId: input.farmhouseId,
          customerId,
          checkIn,
          checkOut,
          guestCount: input.guestCount,
          bookingKind: isDayUse ? BookingKind.DAY_USE : BookingKind.OVERNIGHT,
          bookingState: BookingState.CONFIRMED,
          paymentState: input.paymentPending
            ? PaymentState.NOT_STARTED
            : amountPaise > 0
              ? PaymentState.PAID
              : PaymentState.NOT_STARTED,
          bookingMode: BookingMode.INSTANT,
          currency: 'INR',
          totalPaise: amountPaise,
          amountDueNow: input.paymentPending ? amountPaise : 0,
          amountDueLater: 0,
          paidPaise: input.paymentPending ? 0 : amountPaise,
          customerName: input.customerName,
          customerPhone: input.customerPhone ?? null,
          customerEmail: input.customerEmail ?? null,
          priceSnapshot: { manual: true } as never,
          policySnapshot: { manual: true } as never,
          isManual: true,
        },
      });

      if (isDayUse) {
        await tx.slotUsage.createMany({
          data: slotUsages.map((u) => ({
            slotId: u.slotId,
            usageDate: toUtcDate(u.date),
            bookingId: created.id,
          })),
        });
      }

      return created;
    });

    await recordAuditLog({
      actorId: auth.userId,
      action: 'MANUAL_BOOKING_CREATED',
      entityType: 'booking',
      entityId: booking.id,
      afterState: {
        referenceCode,
        farmhouseId: input.farmhouseId,
        bookingKind: isDayUse ? 'DAY_USE' : 'OVERNIGHT',
        checkIn: checkInIso,
        checkOut: checkOutIso,
        amountPaise,
      },
      ipAddress: auth.ipAddress,
    });

    return booking;
  }
}
