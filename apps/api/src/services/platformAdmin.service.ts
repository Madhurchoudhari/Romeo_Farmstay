import {
  BookingState,
  PaymentState,
  Prisma,
  RoleName,
  SettingScope,
} from '@prisma/client';
import { SETTING_KEYS } from '@romeo/shared';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { badRequest } from '../lib/errors.js';
import type { AuthContext } from '../types/express.js';
import { buildPagination, formatPaginatedResult } from '../utils/pagination.js';
import { recordAuditLog } from './audit.service.js';
import type { PaginatedResult } from '@romeo/shared';

// ---------------------------------------------------------------------------
// Query schemas (kept here to avoid touching shared for read-only admin APIs)
// ---------------------------------------------------------------------------

export const superadminCustomersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});

export const transactionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.nativeEnum(PaymentState).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export const auditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  actorId: z.string().uuid().optional(),
  action: z.string().trim().max(100).optional(),
  entityType: z.string().trim().max(80).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export const updateSettingSchema = z.object({
  key: z.enum(Object.values(SETTING_KEYS) as [string, ...string[]]),
  value: z.unknown(),
});

// ---------------------------------------------------------------------------
// Super Admin platform service
// ---------------------------------------------------------------------------

export class PlatformAdminService {
  static async getDashboard() {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const horizon = new Date(today.getTime() + 30 * 24 * 3600 * 1000);

    const [
      farmhouseStats,
      bookingStateGroups,
      revenueAgg,
      confirmedArrivalsNext30Days,
      upcomingArrivals,
      pendingRequests,
      refundQueue,
      recentBookings,
    ] = await Promise.all([
      prisma.farmhouse.groupBy({
        by: ['isActive', 'isPublished'],
        _count: { _all: true },
      }),
      prisma.booking.groupBy({ by: ['bookingState'], _count: { _all: true } }),
      prisma.booking.aggregate({
        where: { paymentState: { in: [PaymentState.CAPTURED, PaymentState.PAID] } },
        _sum: { paidPaise: true },
      }),
      prisma.booking.count({
        where: { checkIn: { gte: today, lt: horizon }, bookingState: BookingState.CONFIRMED },
      }),
      prisma.booking.count({
        where: {
          checkIn: { gte: new Date(), lt: horizon },
          bookingState: { in: [BookingState.CONFIRMED, BookingState.CHECKED_IN] },
        },
      }),
      prisma.booking.count({ where: { bookingState: BookingState.REQUESTED } }),
      prisma.booking.count({
        where: {
          bookingState: { in: [BookingState.REFUND_PENDING, BookingState.REFUND_REVIEW] },
        },
      }),
      prisma.booking.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          farmhouse: { select: { id: true, name: true, slug: true } },
          customer: { select: { id: true, fullName: true } },
        },
      }),
    ]);

    const byState = Object.fromEntries(
      bookingStateGroups.map((g) => [g.bookingState, g._count._all])
    ) as Record<string, number>;

    const totalFarmhouses = farmhouseStats.reduce((s, g) => s + g._count._all, 0);
    const activeFarmhouses = farmhouseStats
      .filter((g) => g.isActive)
      .reduce((s, g) => s + g._count._all, 0);
    const publishedFarmhouses = farmhouseStats
      .filter((g) => g.isPublished)
      .reduce((s, g) => s + g._count._all, 0);

    return {
      farmhouses: { total: totalFarmhouses, active: activeFarmhouses, published: publishedFarmhouses },
      bookings: {
        total: Object.values(byState).reduce((s, n) => s + n, 0),
        byState,
        upcomingArrivalsNext30Days: upcomingArrivals,
        confirmedArrivalsNext30Days: confirmedArrivalsNext30Days,
      },
      revenuePaise: revenueAgg._sum.paidPaise ?? 0,
      pending: { bookingRequests: pendingRequests, refunds: refundQueue },
      recentBookings,
    };
  }

  static async listCustomers(
    query: z.infer<typeof superadminCustomersQuerySchema>
  ): Promise<PaginatedResult<unknown>> {
    const { page, limit } = query;
    const skip = (page - 1) * limit;

    const customerRole = await prisma.role.findUnique({ where: { name: RoleName.CUSTOMER } });
    if (!customerRole) {
      return formatPaginatedResult([], 0, page, limit);
    }

    const where: Prisma.UserWhereInput = {
      userRoles: { some: { roleId: customerRole.id } },
      ...(query.search
        ? {
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isActive: true,
          createdAt: true,
          customerProfile: { select: { city: true, isBlocked: true } },
          _count: { select: { bookings: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return formatPaginatedResult(items, total, page, limit);
  }

  static async listTransactions(
    query: z.infer<typeof transactionsQuerySchema>
  ): Promise<PaginatedResult<unknown>> {
    const { skip, take, page, limit } = buildPagination({
      page: query.page,
      limit: query.limit,
      sortOrder: 'desc',
    });

    const where: Prisma.PaymentTransactionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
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

  static async listAuditLogs(
    query: z.infer<typeof auditLogsQuerySchema>
  ): Promise<PaginatedResult<unknown>> {
    const { skip, take, page, limit } = buildPagination({
      page: query.page,
      limit: query.limit,
      sortOrder: 'desc',
    });

    const where: Prisma.AuditLogWhereInput = {
      ...(query.actorId ? { actorId: query.actorId } : {}),
      ...(query.action ? { action: { contains: query.action, mode: 'insensitive' } } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return formatPaginatedResult(items, total, page, limit);
  }

  static async listGlobalSettings() {
    const settings = await prisma.setting.findMany({
      where: { scope: SettingScope.GLOBAL, farmhouseId: null },
      orderBy: { key: 'asc' },
    });
    return settings.map((s) => ({
      id: s.id,
      key: s.key,
      value: s.value,
      description: s.description,
      updatedAt: s.updatedAt,
    }));
  }

  static async updateGlobalSetting(
    input: z.infer<typeof updateSettingSchema>,
    auth: AuthContext,
    correlationId?: string
  ) {
    if (!Object.values(SETTING_KEYS).includes(input.key as never)) {
      throw badRequest('Setting key is not configurable');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.setting.findFirst({
        where: { scope: SettingScope.GLOBAL, farmhouseId: null, key: input.key },
      });
      const setting = existing
        ? await tx.setting.update({
            where: { id: existing.id },
            data: { value: input.value as Prisma.InputJsonValue, updatedById: auth.userId },
          })
        : await tx.setting.create({
            data: {
              scope: SettingScope.GLOBAL,
              key: input.key,
              value: input.value as Prisma.InputJsonValue,
              updatedById: auth.userId,
            },
          });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'SETTING_UPDATED',
          entityType: 'setting',
          entityId: setting.id,
          afterState: { key: input.key, value: input.value },
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return setting;
    });

    return { id: updated.id, key: updated.key, value: updated.value, updatedAt: updated.updatedAt };
  }
}
