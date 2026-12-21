import { BookingKind, DiscountType, PriceRuleType, type Prisma, type PrismaClient } from '@prisma/client';
import {
  RoundingRule,
  SETTING_KEYS,
  type NightlyRateBreakdown,
  type QuoteBreakdown,
  type SlotUsageBreakdown,
  type SlotUsageInput,
} from '@romeo/shared';
import {
  formatUtcDateIso,
  getDayOfWeekIso,
  iterateNights,
} from '../lib/date.js';
import { badRequest, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { validateDateRangeBasic } from './availability.service.js';
import { SettingsService } from './settings.service.js';

type DbClient = PrismaClient | Prisma.TransactionClient;

interface TaxAndFeeConfig {
  gstPercent: number;
  serviceFeePercent: number;
}

interface AdvancePolicyConfig {
  type: 'PERCENTAGE' | 'FIXED';
  value: number;
}

export function applyRounding(paise: number, rule: RoundingRule): number {
  switch (rule) {
    case RoundingRule.NEAREST_RUPEE:
      return Math.round(paise / 100) * 100;
    case RoundingRule.CEIL_RUPEE:
      return Math.ceil(paise / 100) * 100;
    case RoundingRule.FLOOR_RUPEE:
      return Math.floor(paise / 100) * 100;
    case RoundingRule.NONE:
    default:
      return Math.round(paise);
  }
}

export class PricingService {
  static async calculateQuote(
    params: {
      farmhouseId: string;
      checkIn: string;
      checkOut: string;
      guestCount: number;
      couponCode?: string;
      addOnIds?: string[];
      bookingKind?: BookingKind;
      slotUsages?: SlotUsageInput[];
    },
    db: DbClient = prisma,
    now: Date = new Date()
  ): Promise<QuoteBreakdown> {
    const nights = validateDateRangeBasic(params.checkIn, params.checkOut);
    const bookingKind = params.bookingKind ?? BookingKind.OVERNIGHT;
    const slotUsages = params.slotUsages ?? [];

    const farmhouse = await db.farmhouse.findUnique({
      where: { id: params.farmhouseId },
      select: {
        id: true,
        isActive: true,
        maxGuests: true,
        baseGuests: true,
        allowExtraGuests: true,
        extraGuestLimit: true,
        extraGuestChargePaise: true,
      },
    });

    if (!farmhouse || !farmhouse.isActive) {
      throw notFound('Farmhouse not found or inactive');
    }

    const totalCapacity =
      farmhouse.maxGuests + (farmhouse.allowExtraGuests ? farmhouse.extraGuestLimit : 0);
    if (params.guestCount > totalCapacity) {
      throw badRequest(`Guest count exceeds maximum capacity (${totalCapacity})`, {
        guests: [`Maximum allowed guests is ${totalCapacity}`],
      });
    }

    const [rules, precedence, taxConfig, roundingRule, advancePolicy] = await Promise.all([
      db.priceRule.findMany({
        where: { farmhouseId: params.farmhouseId, isActive: true },
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
      }),
      SettingsService.getSetting<string[]>(
        SETTING_KEYS.SEASONAL_PRECEDENCE,
        ['HOLIDAY', 'SEASONAL', 'WEEKEND', 'BASE'],
        params.farmhouseId
      ),
      SettingsService.getSetting<TaxAndFeeConfig>(
        SETTING_KEYS.TAX_AND_FEE_RULES,
        { gstPercent: 12, serviceFeePercent: 0 },
        params.farmhouseId
      ),
      SettingsService.getSetting<RoundingRule>(
        SETTING_KEYS.ROUNDING_RULE,
        RoundingRule.NEAREST_RUPEE,
        params.farmhouseId
      ),
      SettingsService.getSetting<AdvancePolicyConfig>(
        SETTING_KEYS.ADVANCE_PAYMENT_POLICY,
        { type: 'PERCENTAGE', value: 100 },
        params.farmhouseId
      ),
    ]);

    const precedenceRank = new Map<string, number>();
    precedence.forEach((rt, idx) => precedenceRank.set(rt, idx));

    const nightDates = bookingKind === BookingKind.DAY_USE ? [] : iterateNights(params.checkIn, params.checkOut);
    const nightlyRates: NightlyRateBreakdown[] = [];
    let accommodationPaise = 0;

    for (const night of nightDates) {
      const dow = getDayOfWeekIso(night);
      const matching = rules.filter((r) => {
        if (r.ruleType === PriceRuleType.EXTRA_GUEST) return false;
        if (r.minNights !== null && nights < r.minNights) return false;
        if (r.daysOfWeek.length > 0 && !r.daysOfWeek.includes(dow)) return false;
        if (r.startDate && night < formatUtcDateIso(r.startDate)) return false;
        if (r.endDate && night > formatUtcDateIso(r.endDate)) return false;
        return true;
      });

      matching.sort((a, b) => {
        const rankA = precedenceRank.get(a.ruleType) ?? 999;
        const rankB = precedenceRank.get(b.ruleType) ?? 999;
        if (rankA !== rankB) return rankA - rankB;
        return b.priority - a.priority;
      });

      const winner = matching[0];
      const amount = winner ? winner.amountPaise : 0;
      accommodationPaise += amount;
      nightlyRates.push({
        date: night,
        ruleType: winner ? winner.ruleType : 'NONE',
        ruleName: winner ? winner.name : 'No active rule',
        amountPaise: amount,
      });
    }

    // Day-use slot usages — each (slot, date) pair is priced at the slot's flat price
    const slotUsageBreakdown: SlotUsageBreakdown[] = [];
    let dayUsePaise = 0;
    if (slotUsages.length > 0) {
      const slotIds = [...new Set(slotUsages.map((u) => u.slotId))];
      const slots = await db.dayUseSlot.findMany({
        where: { id: { in: slotIds }, farmhouseId: params.farmhouseId },
      });
      const slotById = new Map(slots.map((s) => [s.id, s]));
      for (const usage of slotUsages) {
        const slot = slotById.get(usage.slotId);
        if (!slot) {
          throw badRequest('Selected day-use slot is invalid');
        }
        slotUsageBreakdown.push({
          slotId: slot.id,
          name: slot.name,
          startTime: slot.startTime,
          endTime: slot.endTime,
          date: usage.date,
          amountPaise: slot.pricePaise,
        });
        dayUsePaise += slot.pricePaise;
      }
    }
    if (bookingKind === BookingKind.DAY_USE && slotUsageBreakdown.length === 0) {
      throw badRequest('Day-use booking requires at least one slot selection');
    }

    // Billable units for per-night extras: nights for overnight stays,
    // distinct usage dates for pure day-use bookings.
    const billableUnits =
      bookingKind === BookingKind.DAY_USE
        ? new Set(slotUsages.map((u) => u.date)).size
        : nights;

    const baseCap = farmhouse.baseGuests ?? farmhouse.maxGuests;
    const extraGuests = Math.max(0, params.guestCount - baseCap);
    const extraGuestPaise = extraGuests * farmhouse.extraGuestChargePaise * billableUnits;

    // Add-ons
    const requestedAddOnIds = params.addOnIds ?? [];
    const addOnItems: Array<{ id: string; name: string; amountPaise: number }> = [];
    let addOnsPaise = 0;

    if (requestedAddOnIds.length > 0) {
      const addOns = await db.addOn.findMany({
        where: {
          id: { in: requestedAddOnIds },
          isActive: true,
          OR: [{ farmhouseId: params.farmhouseId }, { farmhouseId: null }],
        },
      });
      for (const addOn of addOns) {
        const nightMult = addOn.perNight ? billableUnits : 1;
        const guestMult = addOn.perGuest ? params.guestCount : 1;
        const lineAmount = addOn.amountPaise * nightMult * guestMult;
        addOnsPaise += lineAmount;
        addOnItems.push({ id: addOn.id, name: addOn.name, amountPaise: lineAmount });
      }
    }

    const subtotalPaise = accommodationPaise + dayUsePaise + extraGuestPaise + addOnsPaise;

    // Coupon validation
    let couponResult: QuoteBreakdown['coupon'] = null;
    let discountPaise = 0;

    if (params.couponCode) {
      const normalizedCode = params.couponCode.trim().toUpperCase();
      const coupon = await db.coupon.findUnique({ where: { code: normalizedCode } });

      let rejectionReason: string | null = null;
      if (!coupon || !coupon.isActive) {
        rejectionReason = 'Coupon is invalid or inactive';
      } else if (coupon.farmhouseId && coupon.farmhouseId !== params.farmhouseId) {
        rejectionReason = 'Coupon is not applicable to this farmhouse';
      } else if (coupon.validFrom && now < coupon.validFrom) {
        rejectionReason = 'Coupon is not active yet';
      } else if (coupon.validUntil && now > coupon.validUntil) {
        rejectionReason = 'Coupon has expired';
      } else if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
        rejectionReason = 'Coupon usage limit reached';
      } else if (coupon.minBookingPaise !== null && subtotalPaise < coupon.minBookingPaise) {
        rejectionReason = `Minimum booking value of INR ${Math.ceil(coupon.minBookingPaise / 100)} required`;
      } else {
        if (coupon.discountType === DiscountType.PERCENTAGE) {
          discountPaise = Math.round((subtotalPaise * coupon.discountValue) / 100);
          if (coupon.maxDiscountPaise !== null) {
            discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
          }
        } else {
          discountPaise = coupon.discountValue;
        }
        discountPaise = Math.min(discountPaise, subtotalPaise);
      }

      couponResult = {
        code: normalizedCode,
        applied: rejectionReason === null,
        discountPaise,
        rejectionReason,
      };
    }

    const discountedSubtotal = Math.max(0, subtotalPaise - discountPaise);
    const taxPaise = applyRounding(
      (discountedSubtotal * taxConfig.gstPercent) / 100,
      roundingRule
    );
    const serviceFeePaise = applyRounding(
      (discountedSubtotal * taxConfig.serviceFeePercent) / 100,
      roundingRule
    );
    const totalPaise = applyRounding(
      discountedSubtotal + taxPaise + serviceFeePaise,
      roundingRule
    );

    let amountDueNow = totalPaise;
    if (advancePolicy.type === 'PERCENTAGE') {
      const pct = Math.min(100, Math.max(0, advancePolicy.value));
      amountDueNow = applyRounding((totalPaise * pct) / 100, roundingRule);
    } else {
      amountDueNow = Math.min(totalPaise, Math.max(0, advancePolicy.value));
    }
    const amountDueLater = Math.max(0, totalPaise - amountDueNow);

    return {
      farmhouseId: params.farmhouseId,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      nights: bookingKind === BookingKind.DAY_USE ? billableUnits : nights,
      guestCount: params.guestCount,
      extraGuests,
      currency: 'INR',
      bookingKind,
      nightlyRates,
      slotUsages: slotUsageBreakdown,
      dayUsePaise,
      accommodationPaise,
      extraGuestPaise,
      addOns: addOnItems,
      addOnsPaise,
      subtotalPaise,
      coupon: couponResult,
      discountPaise,
      taxPaise,
      serviceFeePaise,
      totalPaise,
      amountDueNow,
      amountDueLater,
    };
  }
}
