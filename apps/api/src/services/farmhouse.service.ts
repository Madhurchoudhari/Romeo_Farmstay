import { Prisma, SettingScope } from '@prisma/client';
import { SETTING_KEYS } from '@romeo/shared';
import type {
  CreateFarmhouseInput,
  ListFarmhousesQuery,
  PaginatedResult,
  PublicFarmhouseDetail,
  SetFarmhouseAmenitiesInput,
  UpdateFarmhouseInput,
  UpdateFarmhousePolicyInput,
  UpdateOwnFarmhouseInput,
} from '@romeo/shared';
import { prisma } from '../lib/prisma.js';
import { notFound } from '../lib/errors.js';
import type { AuthContext } from '../types/express.js';
import { buildPagination, formatPaginatedResult } from '../utils/pagination.js';
import { recordAuditLog } from './audit.service.js';
import { TenantScopeService } from './tenantAccess.service.js';

const SORTABLE_FIELDS = new Set(['createdAt', 'name', 'city', 'maxGuests']);

const DEFAULT_AMENITIES: { name: string; slug: string; category: string; icon: string }[] = [
  { name: 'Private Pool', slug: 'private-pool', category: 'luxury', icon: '🏊' },
  { name: 'Air Conditioning', slug: 'air-conditioning', category: 'comfort', icon: '❄️' },
  { name: 'WiFi', slug: 'wifi', category: 'essentials', icon: '📶' },
  { name: 'Parking', slug: 'parking', category: 'essentials', icon: '🅿️' },
  { name: 'Kitchen / Cook', slug: 'kitchen-cook', category: 'food', icon: '🍳' },
  { name: 'BBQ', slug: 'bbq', category: 'outdoor', icon: '🔥' },
  { name: 'Bonfire', slug: 'bonfire', category: 'outdoor', icon: '🏕️' },
  { name: 'Indoor Games', slug: 'indoor-games', category: 'entertainment', icon: '🎲' },
  { name: 'DJ / Music System', slug: 'dj-music', category: 'entertainment', icon: '🎵' },
  { name: 'Power Backup', slug: 'power-backup', category: 'essentials', icon: '🔋' },
  { name: 'Garden', slug: 'garden', category: 'outdoor', icon: '🌿' },
  { name: 'Lawn', slug: 'lawn', category: 'outdoor', icon: '🌱' },
  { name: 'Farm Activities', slug: 'farm-activities', category: 'outdoor', icon: '🚜' },
  { name: 'Pet Friendly', slug: 'pet-friendly', category: 'pets', icon: '🐕' },
  { name: 'Hot Water', slug: 'hot-water', category: 'comfort', icon: '🚿' },
  { name: 'TV', slug: 'tv', category: 'entertainment', icon: '📺' },
];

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
          beds: input.beds,
          propertyType: input.propertyType ?? null,
          highlights: input.highlights ?? undefined,
          foodInfo: input.foodInfo ?? undefined,
          hostInfo: input.hostInfo ?? undefined,
          locationInfo: input.locationInfo ?? undefined,
          bestFor: input.bestFor ?? undefined,
          seasonalTag: input.seasonalTag ?? null,
          faqs: input.faqs ?? undefined,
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

    // Attach settlement commission rates (per-farmhouse override + effective rate)
    const commissionSettings = await prisma.setting.findMany({
      where: {
        scope: SettingScope.FARMHOUSE,
        farmhouseId: { in: items.map((f) => f.id) },
        key: SETTING_KEYS.SETTLEMENT_COMMISSION_PERCENT,
      },
      select: { farmhouseId: true, value: true },
    });
    const overrideMap = new Map<string, number>();
    for (const s of commissionSettings) {
      const v = typeof s.value === 'number' ? s.value : Number(s.value);
      if (s.farmhouseId && Number.isFinite(v) && v >= 0 && v <= 100) {
        overrideMap.set(s.farmhouseId, v);
      }
    }
    const { getCommissionPercentFor } = await import('./settlement.service.js');
    const enriched = await Promise.all(
      items.map(async (f) => ({
        ...f,
        commissionPercentOverride: overrideMap.get(f.id) ?? null,
        commissionPercent: await getCommissionPercentFor(f.id),
      }))
    );

    return formatPaginatedResult(enriched, total, page, limit);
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
          ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
          ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
          ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
          ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
          ...(input.maxGuests !== undefined ? { maxGuests: input.maxGuests } : {}),
          ...(input.baseGuests !== undefined ? { baseGuests: input.baseGuests } : {}),
          ...(input.bedrooms !== undefined ? { bedrooms: input.bedrooms } : {}),
          ...(input.bathrooms !== undefined ? { bathrooms: input.bathrooms } : {}),
          ...(input.beds !== undefined ? { beds: input.beds } : {}),
          ...(input.propertyType !== undefined ? { propertyType: input.propertyType } : {}),
          ...(input.highlights !== undefined
            ? {
                highlights:
                  input.highlights === null
                    ? Prisma.DbNull
                    : (input.highlights as Prisma.InputJsonValue),
              }
            : {}),
          ...(input.foodInfo !== undefined
            ? {
                foodInfo:
                  input.foodInfo === null
                    ? Prisma.DbNull
                    : (input.foodInfo as Prisma.InputJsonValue),
              }
            : {}),
          ...(input.hostInfo !== undefined
            ? {
                hostInfo:
                  input.hostInfo === null
                    ? Prisma.DbNull
                    : (input.hostInfo as Prisma.InputJsonValue),
              }
            : {}),
          ...(input.locationInfo !== undefined
            ? {
                locationInfo:
                  input.locationInfo === null
                    ? Prisma.DbNull
                    : (input.locationInfo as Prisma.InputJsonValue),
              }
            : {}),
          ...(input.bestFor !== undefined
            ? {
                bestFor:
                  input.bestFor === null
                    ? Prisma.DbNull
                    : (input.bestFor as Prisma.InputJsonValue),
              }
            : {}),
          ...(input.seasonalTag !== undefined ? { seasonalTag: input.seasonalTag } : {}),
          ...(input.faqs !== undefined
            ? {
                faqs:
                  input.faqs === null
                    ? Prisma.DbNull
                    : (input.faqs as Prisma.InputJsonValue),
              }
            : {}),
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
        dayUseSlots: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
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
      beds: fh.beds,
      propertyType: fh.propertyType,
      highlights: (fh.highlights as string[] | null) ?? null,
      foodInfo: (fh.foodInfo as PublicFarmhouseDetail['foodInfo']) ?? null,
      hostInfo: (fh.hostInfo as PublicFarmhouseDetail['hostInfo']) ?? null,
      locationInfo: (fh.locationInfo as PublicFarmhouseDetail['locationInfo']) ?? null,
      bestFor: (fh.bestFor as string[] | null) ?? null,
      seasonalTag: fh.seasonalTag,
      faqs: (fh.faqs as PublicFarmhouseDetail['faqs']) ?? null,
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
      dayUseSlots: fh.dayUseSlots.map((s) => ({
        id: s.id,
        name: s.name,
        startTime: s.startTime,
        endTime: s.endTime,
        pricePaise: s.pricePaise,
        isActive: s.isActive,
        sortOrder: s.sortOrder,
      })),
    };
  }

  static async getMyFarmhouseMedia(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    return prisma.farmhouseMedia.findMany({
      where: { farmhouseId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  /** List all amenities, seeding the default catalog on first use. */
  static async listAmenities() {
    const count = await prisma.amenity.count();
    if (count === 0) {
      await prisma.amenity.createMany({
        data: DEFAULT_AMENITIES.map((a) => ({
          name: a.name,
          slug: a.slug,
          category: a.category,
          icon: a.icon,
        })),
        skipDuplicates: true,
      });
    }
    return prisma.amenity.findMany({ orderBy: { category: 'asc' } });
  }

  static async getFarmhouseAmenityIds(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    const rows = await prisma.farmhouseAmenity.findMany({
      where: { farmhouseId },
      select: { amenityId: true },
    });
    return rows.map((r) => r.amenityId);
  }

  static async setFarmhouseAmenities(
    farmhouseId: string,
    input: SetFarmhouseAmenitiesInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    return prisma.$transaction(async (tx) => {
      const farmhouse = await tx.farmhouse.findUnique({ where: { id: farmhouseId } });
      if (!farmhouse) throw notFound('Farmhouse not found');

      const valid = await tx.amenity.findMany({
        where: { id: { in: input.amenityIds } },
        select: { id: true },
      });
      const validIds = new Set(valid.map((a) => a.id));

      await tx.farmhouseAmenity.deleteMany({ where: { farmhouseId } });
      if (validIds.size > 0) {
        await tx.farmhouseAmenity.createMany({
          data: [...validIds].map((amenityId) => ({ farmhouseId, amenityId })),
          skipDuplicates: true,
        });
      }

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'FARMHOUSE_AMENITIES_UPDATED',
          entityType: 'farmhouse',
          entityId: farmhouseId,
          afterState: { amenityIds: [...validIds] },
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return { amenityIds: [...validIds] };
    });
  }

  static async getFarmhousePolicy(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    return prisma.farmhousePolicy.findFirst({
      where: { farmhouseId, isActive: true },
      orderBy: { version: 'desc' },
    });
  }

  static async upsertFarmhousePolicy(
    farmhouseId: string,
    input: UpdateFarmhousePolicyInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    return prisma.$transaction(async (tx) => {
      const farmhouse = await tx.farmhouse.findUnique({ where: { id: farmhouseId } });
      if (!farmhouse) throw notFound('Farmhouse not found');

      const existing = await tx.farmhousePolicy.findFirst({
        where: { farmhouseId, isActive: true },
        orderBy: { version: 'desc' },
      });

      const houseRules =
        input.houseRules !== undefined ? input.houseRules : (existing?.houseRules ?? []);
      const cancellationRules =
        input.cancellationRules !== undefined
          ? { ...((existing?.cancellationRules as Record<string, unknown>) ?? {}), ...input.cancellationRules }
          : ((existing?.cancellationRules as Record<string, unknown>) ?? {});

      const houseRulesValue = (houseRules ?? []) as Prisma.InputJsonValue;
      const cancellationRulesValue = cancellationRules as Prisma.InputJsonValue;

      const saved = existing
        ? await tx.farmhousePolicy.update({
            where: { id: existing.id },
            data: { houseRules: houseRulesValue, cancellationRules: cancellationRulesValue },
          })
        : await tx.farmhousePolicy.create({
            data: {
              farmhouseId,
              version: 1,
              houseRules: houseRulesValue,
              cancellationRules: cancellationRulesValue,
            },
          });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'FARMHOUSE_POLICY_UPDATED',
          entityType: 'farmhouse',
          entityId: farmhouseId,
          afterState: { houseRules, cancellationRules },
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return saved;
    });
  }
}
