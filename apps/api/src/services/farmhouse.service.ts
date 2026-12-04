import type { Prisma } from '@prisma/client';
import type {
  CreateFarmhouseInput,
  ListFarmhousesQuery,
  PaginatedResult,
  PublicFarmhouseDetail,
  UpdateFarmhouseInput,
  UpdateOwnFarmhouseInput,
} from '@romeo/shared';
import { prisma } from '../lib/prisma.js';
import { notFound } from '../lib/errors.js';
import type { AuthContext } from '../types/express.js';
import { buildPagination, formatPaginatedResult } from '../utils/pagination.js';
import { recordAuditLog } from './audit.service.js';
import { TenantScopeService } from './tenantAccess.service.js';

const SORTABLE_FIELDS = new Set(['createdAt', 'name', 'city', 'maxGuests']);

export class FarmhouseService {
  static async createFarmhouse(
    input: CreateFarmhouseInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      const created = await tx.farmhouse.create({
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description,
          locationId: input.locationId,
          addressLine1: input.addressLine1,
          city: input.city,
          state: input.state,
          pincode: input.pincode,
          latitude: input.latitude,
          longitude: input.longitude,
          contactPhone: input.contactPhone,
          contactEmail: input.contactEmail,
          timezone: input.timezone,
          bookingMode: input.bookingMode,
          maxGuests: input.maxGuests,
          baseGuests: input.baseGuests,
          bedrooms: input.bedrooms,
          bathrooms: input.bathrooms,
          checkInTime: input.checkInTime,
          checkOutTime: input.checkOutTime,
          minNights: input.minNights,
          isActive: input.isActive,
          isPublished: input.isPublished,
        },
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'FARMHOUSE_CREATED',
          entityType: 'farmhouse',
          entityId: created.id,
          afterState: created,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return created;
    });
  }

  static async updateFarmhouse(
    farmhouseId: string,
    input: UpdateFarmhouseInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.farmhouse.findUnique({ where: { id: farmhouseId } });
      if (!existing) {
        throw notFound('Farmhouse not found');
      }

      const updated = await tx.farmhouse.update({
        where: { id: farmhouseId },
        data: input,
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'FARMHOUSE_UPDATED',
          entityType: 'farmhouse',
          entityId: farmhouseId,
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

  static async deactivateFarmhouse(
    farmhouseId: string,
    auth: AuthContext,
    correlationId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.farmhouse.findUnique({ where: { id: farmhouseId } });
      if (!existing) {
        throw notFound('Farmhouse not found');
      }

      const updated = await tx.farmhouse.update({
        where: { id: farmhouseId },
        data: { isActive: false, isPublished: false },
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'FARMHOUSE_DEACTIVATED',
          entityType: 'farmhouse',
          entityId: farmhouseId,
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

  static async listAllFarmhouses(query: ListFarmhousesQuery): Promise<PaginatedResult<unknown>> {
    const { skip, take, page, limit } = buildPagination(query);
    const where: Prisma.FarmhouseWhereInput = {};
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.isPublished !== undefined) where.isPublished = query.isPublished;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { city: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const sortField = query.sortBy && SORTABLE_FIELDS.has(query.sortBy) ? query.sortBy : 'createdAt';
    const [items, total] = await Promise.all([
      prisma.farmhouse.findMany({
        where,
        skip,
        take,
        orderBy: { [sortField]: query.sortOrder },
      }),
      prisma.farmhouse.count({ where }),
    ]);

    return formatPaginatedResult(items, total, page, limit);
  }

  static async getMyFarmhouses(auth: AuthContext) {
    return prisma.farmhouse.findMany({
      where: {
        id: { in: auth.assignedFarmhouseIds },
      },
      orderBy: { name: 'asc' },
    });
  }

  static async getMyFarmhouseById(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const farmhouse = await prisma.farmhouse.findUnique({
      where: { id: farmhouseId },
    });
    if (!farmhouse) {
      throw notFound('Farmhouse not found');
    }
    return farmhouse;
  }

  static async updateMyFarmhouse(
    farmhouseId: string,
    input: UpdateOwnFarmhouseInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    return prisma.$transaction(async (tx) => {
      const existing = await tx.farmhouse.findUnique({ where: { id: farmhouseId } });
      if (!existing) {
        throw notFound('Farmhouse not found');
      }

      const updated = await tx.farmhouse.update({
        where: { id: farmhouseId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.addressLine1 !== undefined ? { addressLine1: input.addressLine1 } : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
          ...(input.state !== undefined ? { state: input.state } : {}),
          ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
          ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
          ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
          ...(input.maxGuests !== undefined ? { maxGuests: input.maxGuests } : {}),
          ...(input.baseGuests !== undefined ? { baseGuests: input.baseGuests } : {}),
          ...(input.bedrooms !== undefined ? { bedrooms: input.bedrooms } : {}),
          ...(input.bathrooms !== undefined ? { bathrooms: input.bathrooms } : {}),
          ...(input.checkInTime !== undefined ? { checkInTime: input.checkInTime } : {}),
          ...(input.checkOutTime !== undefined ? { checkOutTime: input.checkOutTime } : {}),
          ...(input.minNights !== undefined ? { minNights: input.minNights } : {}),
        },
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'FARMHOUSE_PROFILE_UPDATED_BY_ADMIN',
          entityType: 'farmhouse',
          entityId: farmhouseId,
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

  static async getPublicFarmhouseBySlug(slug: string): Promise<PublicFarmhouseDetail | null> {
    const fh = await prisma.farmhouse.findFirst({
      where: { slug, isActive: true, isPublished: true },
      include: {
        media: {
          where: { isPrivate: false },
          orderBy: { sortOrder: 'asc' },
        },
        amenities: {
          include: { amenity: true },
        },
        policies: {
          where: { isActive: true },
          orderBy: { version: 'desc' },
          take: 1,
        },
        priceRules: {
          where: { isActive: true, ruleType: 'BASE' },
          orderBy: { priority: 'desc' },
          take: 1,
          select: { amountPaise: true },
        },
      },
    });

    if (!fh) {
      return null;
    }

    const policy = fh.policies[0] ?? null;
    const baseNightly = fh.priceRules[0]?.amountPaise ?? null;

    return {
      id: fh.id,
      name: fh.name,
      slug: fh.slug,
      description: fh.description,
      city: fh.city,
      state: fh.state,
      addressLine1: fh.addressLine1,
      pincode: fh.pincode,
      latitude: fh.latitude !== null ? Number(fh.latitude) : null,
      longitude: fh.longitude !== null ? Number(fh.longitude) : null,
      contactPhone: fh.contactPhone,
      timezone: fh.timezone,
      bookingMode: fh.bookingMode,
      maxGuests: fh.maxGuests,
      baseGuests: fh.baseGuests,
      bedrooms: fh.bedrooms,
      bathrooms: fh.bathrooms,
      checkInTime: fh.checkInTime,
      checkOutTime: fh.checkOutTime,
      minNights: fh.minNights,
      maxNights: fh.maxNights,
      bookingHorizonDays: fh.bookingHorizonDays,
      allowExtraGuests: fh.allowExtraGuests,
      extraGuestLimit: fh.extraGuestLimit,
      extraGuestChargePaise: fh.extraGuestChargePaise,
      starting_price_paise: baseNightly,
      currency: 'INR',
      media: fh.media.map((m) => ({
        id: m.id,
        url: m.url,
        mediaType: m.mediaType,
        caption: m.caption,
        sortOrder: m.sortOrder,
      })),
      amenities: fh.amenities.map((a) => ({
        id: a.amenity.id,
        name: a.amenity.name,
        slug: a.amenity.slug,
        category: a.amenity.category,
        icon: a.amenity.icon,
      })),
      policy: policy
        ? {
            version: policy.version,
            cancellationRules:
              (policy.cancellationRules as Record<string, unknown> | null) ?? null,
            houseRules: policy.houseRules,
          }
        : null,
    };
  }

  static async getMyFarmhouseMedia(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    return prisma.farmhouseMedia.findMany({
      where: { farmhouseId },
      orderBy: { sortOrder: 'asc' },
    });
  }
}
