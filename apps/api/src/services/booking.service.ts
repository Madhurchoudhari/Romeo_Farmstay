import type { Prisma } from '@prisma/client';
import {
  ErrorCode,
  SETTING_KEYS,
  type CreateInventoryHoldInput,
  type ListBookingsQuery,
  type ListCustomerBookingsQuery,
  type PaginatedResult,
} from '@romeo/shared';
import { env } from '../config/env.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import type { AuthContext } from '../types/express.js';
import { buildPagination, formatPaginatedResult } from '../utils/pagination.js';
import { recordAuditLog } from './audit.service.js';
import { SettingsService } from './settings.service.js';
import { TenantScopeService } from './tenantAccess.service.js';

const SORTABLE_FIELDS = new Set(['createdAt', 'checkIn', 'checkOut', 'totalPaise']);

export class BookingService {
  static async listAdminBookings(
    query: ListBookingsQuery,
    auth: AuthContext
  ): Promise<PaginatedResult<unknown>> {
    const { skip, take, page, limit } = buildPagination(query);

    // Tenant isolation enforced via DB-derived assignedFarmhouseIds
    const tenantFilter = TenantScopeService.getScopedFarmhouseFilter(auth, query.farmhouseId);

    const where: Prisma.BookingWhereInput = {
      ...tenantFilter,
      ...(query.bookingState ? { bookingState: query.bookingState } : {}),
      ...(query.paymentState ? { paymentState: query.paymentState } : {}),
      ...(query.search
        ? {
            OR: [
              { referenceCode: { contains: query.search, mode: 'insensitive' } },
              {
                customer: {
                  OR: [
                    { fullName: { contains: query.search, mode: 'insensitive' } },
                    { email: { contains: query.search, mode: 'insensitive' } },
                    { phone: { contains: query.search } },
                  ],
                },
              },
            ],
          }
        : {}),
      ...(query.checkInFrom || query.checkInTo
        ? {
            checkIn: {
              ...(query.checkInFrom ? { gte: new Date(query.checkInFrom) } : {}),
              ...(query.checkInTo ? { lte: new Date(query.checkInTo) } : {}),
            },
          }
        : {}),
    };

    const sortField = query.sortBy && SORTABLE_FIELDS.has(query.sortBy) ? query.sortBy : 'createdAt';

    const [items, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        skip,
        take,
        orderBy: { [sortField]: query.sortOrder },
        include: {
          farmhouse: { select: { id: true, name: true, slug: true } },
          customer: { select: { id: true, fullName: true, phone: true, email: true } },
        },
      }),
      prisma.booking.count({ where }),
    ]);

    return formatPaginatedResult(items, total, page, limit);
  }

  static async getAdminBookingById(bookingId: string, auth: AuthContext) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        farmhouse: { select: { id: true, name: true, slug: true } },
        customer: { select: { id: true, fullName: true, phone: true, email: true } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!booking) {
      throw notFound('Booking not found');
    }

    TenantScopeService.assertFarmhouseAccess(auth, booking.farmhouseId);
    return booking;
  }

  static async listCustomerBookings(
    query: ListCustomerBookingsQuery,
    auth: AuthContext
  ): Promise<PaginatedResult<unknown>> {
    const { skip, take, page, limit } = buildPagination(query);

    const where: Prisma.BookingWhereInput = {
      customerId: auth.userId,
      ...(query.bookingState ? { bookingState: query.bookingState } : {}),
      ...(query.paymentState ? { paymentState: query.paymentState } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          farmhouse: {
            select: { id: true, name: true, slug: true, city: true, state: true },
          },
        },
      }),
      prisma.booking.count({ where }),
    ]);

    return formatPaginatedResult(items, total, page, limit);
  }

  static async getCustomerBookingById(bookingId: string, auth: AuthContext) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        farmhouse: { select: { id: true, name: true, slug: true, city: true, state: true } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!booking) {
      throw notFound('Booking not found');
    }

    TenantScopeService.assertCustomerBookingAccess(auth, booking);
    return booking;
  }

  /**
   * Creates a short-lived inventory hold.
   * Relies on PostgreSQL EXCLUDE USING gist (farmhouse_id WITH =, stay_range WITH &&)
   * so overlapping active holds or bookings are impossible even under concurrency.
   */
  static async createInventoryHold(
    input: CreateInventoryHoldInput,
    userId: string | null,
    meta: { ipAddress: string; correlationId?: string }
  ) {
    const checkInDate = new Date(`${input.checkIn}T00:00:00.000Z`);
    const checkOutDate = new Date(`${input.checkOut}T00:00:00.000Z`);

    if (checkOutDate <= checkInDate) {
      throw badRequest('checkOut must be after checkIn');
    }

    const farmhouse = await prisma.farmhouse.findUnique({
      where: { id: input.farmhouseId },
      select: { id: true, isActive: true, maxGuests: true },
    });

    if (!farmhouse || !farmhouse.isActive) {
      throw notFound('Farmhouse not found or inactive');
    }

    if (input.guestCount > farmhouse.maxGuests) {
      throw badRequest(`Guest count exceeds maximum capacity (${farmhouse.maxGuests})`);
    }

    const holdTtlMinutes = await SettingsService.getSetting<number>(
      SETTING_KEYS.HOLD_TTL_MINUTES,
      env.DEFAULT_HOLD_TTL_MINUTES,
      input.farmhouseId
    );
    const expiresAt = new Date(Date.now() + holdTtlMinutes * 60 * 1000);

    try {
      return await prisma.$transaction(async (tx) => {
        // Also check against active bookings in case a booking overlaps this range
        const overlappingBooking = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM bookings
          WHERE farmhouse_id = ${input.farmhouseId}::uuid
            AND booking_state IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN')
            AND stay_range && daterange(${input.checkIn}::date, ${input.checkOut}::date, '[)')
          LIMIT 1
        `;

        if (overlappingBooking.length > 0) {
          throw conflict('Dates overlap with an existing booking', ErrorCode.DATE_CONFLICT);
        }

        const hold = await tx.inventoryHold.create({
          data: {
            farmhouseId: input.farmhouseId,
            userId,
            checkIn: checkInDate,
            checkOut: checkOutDate,
            guestCount: input.guestCount,
            status: 'ACTIVE',
            expiresAt,
          },
        });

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
        throw conflict(
          'Selected dates overlap with an active hold',
          ErrorCode.DATE_CONFLICT
        );
      }
      throw err;
    }
  }
}
