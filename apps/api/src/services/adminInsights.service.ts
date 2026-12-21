import { BookingState, PaymentState, Prisma } from '@prisma/client';
import { RoleName } from '@romeo/shared';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import type { AuthContext } from '../types/express.js';
import { buildPagination, formatPaginatedResult } from '../utils/pagination.js';
import { maskBookingCustomerContacts } from './booking.service.js';
import { TenantScopeService } from './tenantAccess.service.js';
import type { PaginatedResult } from '@romeo/shared';

export const adminTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.nativeEnum(PaymentState).optional(),
  farmhouseId: z.string().uuid().optional(),
});

export const adminReportQuerySchema = z.object({
  farmhouseId: z.string().uuid().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

function scopedFarmhouseIds(auth: AuthContext, requested?: string): string[] {
  const filter = TenantScopeService.getScopedFarmhouseFilter(auth, requested) as {
    farmhouseId?: string | { in: string[] };
  };
  if (filter.farmhouseId === undefined) return [];
  if (typeof filter.farmhouseId === 'string') return [filter.farmhouseId];
  return filter.farmhouseId.in;
}

export class AdminInsightsService {
  /**
   * Customers who have at least one booking at the admin's assigned farmhouse(s).
   * Booking counts are restricted to the same scoped farmhouses (no cross-tenant leak).
   */
  static async listCustomers(
    auth: AuthContext,
    query: { page: number; limit: number; search?: string }
  ): Promise<PaginatedResult<unknown>> {
    const { page, limit } = query;
    const skip = (page - 1) * limit;
    const farmhouseIds = scopedFarmhouseIds(auth);
    if (farmhouseIds.length === 0) {
      return formatPaginatedResult([], 0, page, limit);
    }

    const isSuperAdmin = auth.roles.includes(RoleName.SUPER_ADMIN);
    const groups = await prisma.booking.groupBy({
      by: ['customerId'],
      where: { farmhouseId: { in: farmhouseIds } },
      _count: { _all: true },
      _max: { createdAt: true },
      orderBy: { _max: { createdAt: 'desc' } },
    });

    const total = groups.length;
    const pageGroups = groups.slice(skip, skip + limit);
    const customerIds = pageGroups.map((g) => g.customerId);

    const users = await prisma.user.findMany({
      where: {
        id: { in: customerIds },
        ...(query.search
          ? {
              OR: [
                { fullName: { contains: query.search, mode: 'insensitive' } },
                ...(isSuperAdmin
                  ? [
                      { email: { contains: query.search, mode: 'insensitive' as const } },
                      { phone: { contains: query.search } },
                    ]
                  : []),
              ],
            }
          : {}),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        customerProfile: { select: { city: true, isBlocked: true } },
      },
    });

    const countMap = new Map(pageGroups.map((g) => [g.customerId, g._count._all]));

    // Prefer the name the guest typed at booking over the account profile name.
    const nameRows = await prisma.booking.findMany({
      where: {
        customerId: { in: customerIds },
        farmhouseId: { in: farmhouseIds },
        customerName: { not: null },
      },
      orderBy: { createdAt: 'desc' },
      select: { customerId: true, customerName: true },
      take: 1000,
    });
    const displayNameMap = new Map<string, string>();
    for (const row of nameRows) {
      if (row.customerName && !displayNameMap.has(row.customerId)) {
        displayNameMap.set(row.customerId, row.customerName);
      }
    }

    const items = users.map((u) => ({
      ...u,
      displayName: displayNameMap.get(u.id) ?? u.fullName,
      // Farmhouse admins must not see customer contact details — only super admin does.
      ...(isSuperAdmin ? {} : { email: null, phone: null }),
      bookingCount: countMap.get(u.id) ?? 0,
    }));

    // Note: search filter applied post-grouping may shrink the page; acceptable for admin scale.
    return formatPaginatedResult(items, total, page, limit);
  }

  /** All bookings a customer made at the admin's scoped farmhouse(s). */
  static async listCustomerBookings(auth: AuthContext, customerId: string) {
    const farmhouseIds = scopedFarmhouseIds(auth);
    if (farmhouseIds.length === 0) return [];

    const items = await prisma.booking.findMany({
      where: { customerId, farmhouseId: { in: farmhouseIds } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        referenceCode: true,
        farmhouseId: true,
        checkIn: true,
        checkOut: true,
        guestCount: true,
        bookingState: true,
        paymentState: true,
        totalPaise: true,
        paidPaise: true,
        isManual: true,
        createdAt: true,
        customer: { select: { id: true, fullName: true, phone: true, email: true } },
        farmhouse: { select: { id: true, name: true, slug: true } },
      },
    });

    return items.map((b) => maskBookingCustomerContacts(b, auth));
  }

  static async listPayments(
    auth: AuthContext,
    query: z.infer<typeof adminTransactionsQuerySchema>
  ): Promise<PaginatedResult<unknown>> {
    const { skip, take, page, limit } = buildPagination({
      page: query.page,
      limit: query.limit,
      sortOrder: 'desc',
    });
    const farmhouseIds = scopedFarmhouseIds(auth, query.farmhouseId);
    if (farmhouseIds.length === 0) {
      return formatPaginatedResult([], 0, page, limit);
    }

    const where: Prisma.PaymentTransactionWhereInput = {
      booking: { farmhouseId: { in: farmhouseIds } },
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.paymentTransaction.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          booking: {
            select: {
              id: true,
              referenceCode: true,
              farmhouse: { select: { id: true, name: true, slug: true } },
            },
          },
        },
      }),
      prisma.paymentTransaction.count({ where }),
    ]);

    return formatPaginatedResult(items, total, page, limit);
  }

  /**
   * Lightweight report: bookings by state + collected revenue for scoped farmhouse(s).
   */
  static async getReportsSummary(
    auth: AuthContext,
    query: z.infer<typeof adminReportQuerySchema>
  ) {
    const farmhouseIds = scopedFarmhouseIds(auth, query.farmhouseId);
    if (farmhouseIds.length === 0) {
      return {
        farmhouses: [],
        bookingsByState: {},
        totalBookings: 0,
        revenuePaise: 0,
        period: { from: query.from ?? null, to: query.to ?? null },
      };
    }

    const dateFilter: Prisma.BookingWhereInput =
      query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {};

    const where: Prisma.BookingWhereInput = {
      farmhouseId: { in: farmhouseIds },
      ...dateFilter,
    };

    const [stateGroups, revenueAgg, farmhouses] = await Promise.all([
      prisma.booking.groupBy({ by: ['bookingState'], where, _count: { _all: true } }),
      prisma.booking.aggregate({
        where: {
          ...where,
          paymentState: { in: [PaymentState.CAPTURED, PaymentState.PAID] },
        },
        _sum: { paidPaise: true },
      }),
      prisma.farmhouse.findMany({
        where: { id: { in: farmhouseIds } },
        select: { id: true, name: true, slug: true },
      }),
    ]);

    const byState = Object.fromEntries(
      stateGroups.map((g) => [g.bookingState, g._count._all])
    ) as Record<BookingState, number>;

    return {
      farmhouses,
      bookingsByState: byState,
      totalBookings: stateGroups.reduce((s, g) => s + g._count._all, 0),
      revenuePaise: revenueAgg._sum.paidPaise ?? 0,
      period: { from: query.from ?? null, to: query.to ?? null },
    };
  }
}
