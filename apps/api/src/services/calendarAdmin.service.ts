import { SettingScope } from '@prisma/client';
import {
  ErrorCode,
  SETTING_KEYS,
  type CalendarRangeQuery,
  type CreateDateBlockInput,
  type CreatePriceRuleInput,
  type UpdateFarmhouseBookingSettingsInput,
  type UpdatePriceRuleInput,
} from '@romeo/shared';
import { toUtcDate } from '../lib/date.js';
import { conflict, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import type { AuthContext } from '../types/express.js';
import { recordAuditLog } from './audit.service.js';
import { validateDateRangeBasic } from './availability.service.js';
import { SettingsService } from './settings.service.js';
import { TenantScopeService } from './tenantAccess.service.js';

export class CalendarAdminService {
  static async getCalendar(
    farmhouseId: string,
    query: CalendarRangeQuery,
    auth: AuthContext
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    validateDateRangeBasic(query.from, query.to);

    const fromDate = toUtcDate(query.from);
    const toDate = toUtcDate(query.to);
    const now = new Date();

    const [bookings, holds, blocks] = await Promise.all([
      prisma.booking.findMany({
        where: {
          farmhouseId,
          bookingState: {
            in: ['HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN'],
          },
          checkIn: { lt: toDate },
          checkOut: { gt: fromDate },
        },
        select: {
          id: true,
          referenceCode: true,
          checkIn: true,
          checkOut: true,
          guestCount: true,
          bookingState: true,
          paymentState: true,
        },
        orderBy: { checkIn: 'asc' },
      }),
      prisma.inventoryHold.findMany({
        where: {
          farmhouseId,
          status: 'ACTIVE',
          expiresAt: { gt: now },
          checkIn: { lt: toDate },
          checkOut: { gt: fromDate },
        },
        select: {
          id: true,
          checkIn: true,
          checkOut: true,
          guestCount: true,
          expiresAt: true,
        },
        orderBy: { checkIn: 'asc' },
      }),
      prisma.dateBlock.findMany({
        where: {
          farmhouseId,
          checkIn: { lt: toDate },
          checkOut: { gt: fromDate },
        },
        orderBy: { checkIn: 'asc' },
      }),
    ]);

    return { bookings, holds, blocks };
  }

  static async listPriceRules(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    return prisma.priceRule.findMany({
      where: { farmhouseId },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    });
  }

  static async createPriceRule(
    farmhouseId: string,
    input: CreatePriceRuleInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    return prisma.$transaction(async (tx) => {
      const created = await tx.priceRule.create({
        data: {
          farmhouseId,
          name: input.name,
          ruleType: input.ruleType,
          amountPaise: input.amountPaise,
          daysOfWeek: input.daysOfWeek,
          startDate: input.startDate ? toUtcDate(input.startDate) : null,
          endDate: input.endDate ? toUtcDate(input.endDate) : null,
          minNights: input.minNights ?? null,
          priority: input.priority,
          isActive: input.isActive,
        },
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'PRICE_RULE_CREATED',
          entityType: 'price_rule',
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

  static async updatePriceRule(
    farmhouseId: string,
    ruleId: string,
    input: UpdatePriceRuleInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    return prisma.$transaction(async (tx) => {
      const existing = await tx.priceRule.findFirst({
        where: { id: ruleId, farmhouseId },
      });
      if (!existing) {
        throw notFound('Price rule not found');
      }

      const updated = await tx.priceRule.update({
        where: { id: ruleId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.ruleType !== undefined ? { ruleType: input.ruleType } : {}),
          ...(input.amountPaise !== undefined ? { amountPaise: input.amountPaise } : {}),
          ...(input.daysOfWeek !== undefined ? { daysOfWeek: input.daysOfWeek } : {}),
          ...(input.startDate !== undefined
            ? { startDate: input.startDate ? toUtcDate(input.startDate) : null }
            : {}),
          ...(input.endDate !== undefined
            ? { endDate: input.endDate ? toUtcDate(input.endDate) : null }
            : {}),
          ...(input.minNights !== undefined ? { minNights: input.minNights } : {}),
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'PRICE_RULE_UPDATED',
          entityType: 'price_rule',
          entityId: ruleId,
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

  static async deletePriceRule(
    farmhouseId: string,
    ruleId: string,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    return prisma.$transaction(async (tx) => {
      const existing = await tx.priceRule.findFirst({
        where: { id: ruleId, farmhouseId },
      });
      if (!existing) {
        throw notFound('Price rule not found');
      }

      await tx.priceRule.delete({ where: { id: ruleId } });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'PRICE_RULE_DELETED',
          entityType: 'price_rule',
          entityId: ruleId,
          beforeState: existing,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );
    });
  }

  static async listDateBlocks(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    return prisma.dateBlock.findMany({
      where: { farmhouseId },
      orderBy: { checkIn: 'asc' },
    });
  }

  static async createDateBlock(
    farmhouseId: string,
    input: CreateDateBlockInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    validateDateRangeBasic(input.checkIn, input.checkOut);

    const now = new Date();
    const checkInDate = toUtcDate(input.checkIn);
    const checkOutDate = toUtcDate(input.checkOut);

    return prisma.$transaction(async (tx) => {
      const overlappingBooking = await tx.booking.findFirst({
        where: {
          farmhouseId,
          bookingState: {
            in: ['HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN'],
          },
          checkIn: { lt: checkOutDate },
          checkOut: { gt: checkInDate },
        },
        select: { id: true, referenceCode: true, checkIn: true, checkOut: true, bookingState: true },
      });

      if (overlappingBooking) {
        throw conflict('Date block overlaps an active booking', ErrorCode.DATE_CONFLICT);
      }

      const overlappingHold = await tx.inventoryHold.findFirst({
        where: {
          farmhouseId,
          status: 'ACTIVE',
          expiresAt: { gt: now },
          checkIn: { lt: checkOutDate },
          checkOut: { gt: checkInDate },
        },
        select: { id: true, checkIn: true, checkOut: true, expiresAt: true },
      });

      if (overlappingHold) {
        throw conflict('Date block overlaps an active inventory hold', ErrorCode.DATE_CONFLICT);
      }

      const block = await tx.dateBlock.create({
        data: {
          farmhouseId,
          checkIn: checkInDate,
          checkOut: checkOutDate,
          reason: input.reason ?? null,
          createdBy: auth.userId,
        },
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'DATE_BLOCK_CREATED',
          entityType: 'date_block',
          entityId: block.id,
          afterState: block,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return block;
    });
  }

  static async deleteDateBlock(
    farmhouseId: string,
    blockId: string,
    auth: AuthContext,
    correlationId?: string
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    return prisma.$transaction(async (tx) => {
      const existing = await tx.dateBlock.findFirst({
        where: { id: blockId, farmhouseId },
      });
      if (!existing) {
        throw notFound('Date block not found');
      }

      await tx.dateBlock.delete({ where: { id: blockId } });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'DATE_BLOCK_DELETED',
          entityType: 'date_block',
          entityId: blockId,
          beforeState: existing,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );
    });
  }

  static async getBookingSettings(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const farmhouse = await prisma.farmhouse.findUnique({
      where: { id: farmhouseId },
      select: {
        id: true,
        minNights: true,
        maxNights: true,
        bookingHorizonDays: true,
        maxGuests: true,
        baseGuests: true,
        allowExtraGuests: true,
        extraGuestLimit: true,
        extraGuestChargePaise: true,
      },
    });
    if (!farmhouse) {
      throw notFound('Farmhouse not found');
    }

    const advancePolicy = await SettingsService.getSetting(
      SETTING_KEYS.ADVANCE_PAYMENT_POLICY,
      { type: 'PERCENTAGE', value: 100 },
      farmhouseId
    );

    return { ...farmhouse, advancePolicy };
  }

  static async updateBookingSettings(
    farmhouseId: string,
    input: UpdateFarmhouseBookingSettingsInput,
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
          ...(input.minNights !== undefined ? { minNights: input.minNights } : {}),
          ...(input.maxNights !== undefined ? { maxNights: input.maxNights } : {}),
          ...(input.bookingHorizonDays !== undefined
            ? { bookingHorizonDays: input.bookingHorizonDays }
            : {}),
          ...(input.maxGuests !== undefined ? { maxGuests: input.maxGuests } : {}),
          ...(input.baseGuests !== undefined ? { baseGuests: input.baseGuests } : {}),
          ...(input.allowExtraGuests !== undefined
            ? { allowExtraGuests: input.allowExtraGuests }
            : {}),
          ...(input.extraGuestLimit !== undefined
            ? { extraGuestLimit: input.extraGuestLimit }
            : {}),
          ...(input.extraGuestChargePaise !== undefined
            ? { extraGuestChargePaise: input.extraGuestChargePaise }
            : {}),
        },
        select: {
          id: true,
          minNights: true,
          maxNights: true,
          bookingHorizonDays: true,
          maxGuests: true,
          baseGuests: true,
          allowExtraGuests: true,
          extraGuestLimit: true,
          extraGuestChargePaise: true,
        },
      });

      if (input.advancePolicy) {
        await tx.setting.upsert({
          where: {
            scope_farmhouseId_key: {
              scope: SettingScope.FARMHOUSE,
              farmhouseId,
              key: SETTING_KEYS.ADVANCE_PAYMENT_POLICY,
            },
          },
          update: {
            value: input.advancePolicy,
            updatedById: auth.userId,
          },
          create: {
            scope: SettingScope.FARMHOUSE,
            farmhouseId,
            key: SETTING_KEYS.ADVANCE_PAYMENT_POLICY,
            value: input.advancePolicy,
            updatedById: auth.userId,
          },
        });
      }

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'FARMHOUSE_BOOKING_SETTINGS_UPDATED',
          entityType: 'farmhouse',
          entityId: farmhouseId,
          beforeState: existing,
          afterState: { ...updated, advancePolicy: input.advancePolicy },
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return updated;
    });
  }
}
