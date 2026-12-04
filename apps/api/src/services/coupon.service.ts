import type { Prisma } from '@prisma/client';
import {
  ErrorCode,
  type CreateCouponInput,
  type ListCouponsQuery,
  type PaginatedResult,
  type UpdateCouponInput,
} from '@romeo/shared';
import { prisma } from '../lib/prisma.js';
import { conflict, notFound } from '../lib/errors.js';
import type { AuthContext } from '../types/express.js';
import { buildPagination, formatPaginatedResult } from '../utils/pagination.js';
import { recordAuditLog } from './audit.service.js';
import { TenantScopeService } from './tenantAccess.service.js';

function toCouponData(input: Partial<CreateCouponInput>) {
  const data: Prisma.CouponUncheckedUpdateInput = {};
  if (input.discountType !== undefined) data.discountType = input.discountType;
  if (input.discountValue !== undefined) data.discountValue = input.discountValue;
  if (input.maxDiscountPaise !== undefined) data.maxDiscountPaise = input.maxDiscountPaise;
  if (input.minBookingPaise !== undefined) data.minBookingPaise = input.minBookingPaise;
  if (input.usageLimit !== undefined) data.usageLimit = input.usageLimit;
  if (input.validFrom !== undefined) data.validFrom = input.validFrom ? new Date(input.validFrom) : null;
  if (input.validUntil !== undefined)
    data.validUntil = input.validUntil ? new Date(input.validUntil) : null;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  return data;
}

export class CouponService {
  static async listCoupons(
    query: ListCouponsQuery,
    opts: { farmhouseId?: string | null; all?: boolean } = {}
  ): Promise<PaginatedResult<unknown>> {
    const { skip, take, page, limit } = buildPagination(query);

    const where: Prisma.CouponWhereInput = {};
    if (opts.all) {
      if (query.farmhouseId !== undefined) where.farmhouseId = query.farmhouseId;
    } else {
      where.farmhouseId = opts.farmhouseId ?? null;
    }
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.search) {
      where.code = { contains: query.search, mode: 'insensitive' };
    }

    const [items, total] = await Promise.all([
      prisma.coupon.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { farmhouse: { select: { id: true, name: true, slug: true } } },
      }),
      prisma.coupon.count({ where }),
    ]);

    return formatPaginatedResult(items, total, page, limit);
  }

  static async createCoupon(
    input: CreateCouponInput,
    farmhouseId: string | null,
    auth: AuthContext,
    correlationId?: string
  ) {
    const code = input.code.trim().toUpperCase();
    const existing = await prisma.coupon.findUnique({ where: { code } });
    if (existing) {
      throw conflict('A coupon with this code already exists', ErrorCode.CONFLICT);
    }

    return prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.create({
        data: {
          code,
          farmhouseId,
          discountType: input.discountType,
          discountValue: input.discountValue,
          maxDiscountPaise: input.maxDiscountPaise ?? null,
          minBookingPaise: input.minBookingPaise ?? null,
          usageLimit: input.usageLimit ?? null,
          validFrom: input.validFrom ? new Date(input.validFrom) : null,
          validUntil: input.validUntil ? new Date(input.validUntil) : null,
          isActive: input.isActive,
        },
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'COUPON_CREATED',
          entityType: 'coupon',
          entityId: coupon.id,
          afterState: coupon,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return coupon;
    });
  }

  static async updateCoupon(
    couponId: string,
    input: UpdateCouponInput,
    auth: AuthContext,
    correlationId?: string,
    expectedFarmhouseId?: string | null
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.coupon.findUnique({ where: { id: couponId } });
      if (!existing) {
        throw notFound('Coupon not found');
      }
      if (expectedFarmhouseId !== undefined && existing.farmhouseId !== expectedFarmhouseId) {
        throw notFound('Coupon not found');
      }

      const data = toCouponData(input);
      if (input.code !== undefined) {
        const code = input.code.trim().toUpperCase();
        const dup = await tx.coupon.findUnique({ where: { code } });
        if (dup && dup.id !== couponId) {
          throw conflict('A coupon with this code already exists', ErrorCode.CONFLICT);
        }
        data.code = code;
      }

      const updated = await tx.coupon.update({ where: { id: couponId }, data });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'COUPON_UPDATED',
          entityType: 'coupon',
          entityId: couponId,
          beforeState: existing,
          afterState: updated,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return updated;
    });
  }

  static async deleteCoupon(
    couponId: string,
    auth: AuthContext,
    correlationId?: string,
    expectedFarmhouseId?: string | null
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.coupon.findUnique({ where: { id: couponId } });
      if (!existing) {
        throw notFound('Coupon not found');
      }
      if (expectedFarmhouseId !== undefined && existing.farmhouseId !== expectedFarmhouseId) {
        throw notFound('Coupon not found');
      }

      await tx.coupon.delete({ where: { id: couponId } });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'COUPON_DELETED',
          entityType: 'coupon',
          entityId: couponId,
          beforeState: existing,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return { id: couponId };
    });
  }

  static async getCouponUsage(couponId: string, auth: AuthContext) {
    const coupon = await prisma.coupon.findUnique({ where: { id: couponId } });
    if (!coupon) {
      throw notFound('Coupon not found');
    }
    if (coupon.farmhouseId) {
      TenantScopeService.assertFarmhouseAccess(auth, coupon.farmhouseId);
    }

    const [redeemedBookings, totalDiscountPaise] = await Promise.all([
      prisma.booking.count({
        where: {
          priceSnapshot: { path: ['coupon', 'code'], equals: coupon.code },
        },
      }),
      prisma.booking.aggregate({
        where: {
          priceSnapshot: { path: ['coupon', 'code'], equals: coupon.code },
        },
        _sum: { totalPaise: true },
      }),
    ]);

    return {
      couponId: coupon.id,
      code: coupon.code,
      usedCount: coupon.usedCount,
      usageLimit: coupon.usageLimit,
      bookingsWithCoupon: redeemedBookings,
      bookingValuePaise: totalDiscountPaise._sum.totalPaise ?? 0,
    };
  }
}
