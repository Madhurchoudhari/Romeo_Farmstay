import { z } from 'zod';
import { BookingKind, DiscountType, PriceRuleType } from '../enums.js';
import { isoDateSchema, paginationQuerySchema, uuidSchema } from './common.js';

export const createPriceRuleSchema = z.object({
  name: z.string().trim().min(2).max(120),
  ruleType: z.nativeEnum(PriceRuleType),
  amountPaise: z.number().int().min(0).max(100_000_000),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
  startDate: isoDateSchema.optional().nullable(),
  endDate: isoDateSchema.optional().nullable(),
  minNights: z.number().int().min(1).max(365).optional().nullable(),
  priority: z.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
});

export const updatePriceRuleSchema = createPriceRuleSchema.partial();

export const createDateBlockSchema = z.object({
  checkIn: isoDateSchema,
  checkOut: isoDateSchema,
  reason: z.string().trim().max(255).optional(),
});

export const calendarRangeQuerySchema = z.object({
  from: isoDateSchema,
  to: isoDateSchema,
});

export const updateFarmhouseBookingSettingsSchema = z
  .object({
    minNights: z.number().int().min(1).max(365).optional(),
    maxNights: z.number().int().min(1).max(365).optional(),
    bookingHorizonDays: z.number().int().min(1).max(1095).optional(),
    maxGuests: z.number().int().min(1).max(200).optional(),
    baseGuests: z.number().int().min(1).max(200).optional(),
    allowExtraGuests: z.boolean().optional(),
    extraGuestLimit: z.number().int().min(0).max(100).optional(),
    extraGuestChargePaise: z.number().int().min(0).max(10_000_000).optional(),
    advancePolicy: z
      .object({
        type: z.enum(['PERCENTAGE', 'FIXED']),
        value: z.number().int().min(0),
      })
      .optional(),
  })
  .strict();

const timeOfDaySchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM 24-hour format');

export const slotUsageInputSchema = z.object({
  slotId: uuidSchema,
  date: isoDateSchema,
});

export const createHoldV2Schema = z.object({
  farmhouseId: uuidSchema,
  checkIn: isoDateSchema,
  checkOut: isoDateSchema,
  guestCount: z.number().int().min(1).max(200),
  couponCode: z.string().trim().min(1).max(64).optional(),
  addOnIds: z.array(uuidSchema).default([]),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  bookingKind: z.nativeEnum(BookingKind).optional(),
  slotUsages: z.array(slotUsageInputSchema).max(60).optional(),
});

export const createDayUseSlotSchema = z.object({
  name: z.string().trim().min(2).max(80),
  startTime: timeOfDaySchema,
  endTime: timeOfDaySchema,
  pricePaise: z.number().int().min(0).max(100_000_000),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(0),
});

export const updateDayUseSlotSchema = createDayUseSlotSchema.partial();

export interface SlotUsageBreakdown {
  slotId: string;
  name: string;
  startTime: string;
  endTime: string;
  date: string;
  amountPaise: number;
}

export interface DayUseSlotInfo {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  pricePaise: number;
  isActive: boolean;
  sortOrder: number;
}

export interface NightlyRateBreakdown {
  date: string;
  ruleType: string;
  ruleName: string;
  amountPaise: number;
}

export interface QuoteBreakdown {
  farmhouseId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestCount: number;
  extraGuests: number;
  currency: string;
  bookingKind: BookingKind;
  nightlyRates: NightlyRateBreakdown[];
  slotUsages: SlotUsageBreakdown[];
  dayUsePaise: number;
  accommodationPaise: number;
  extraGuestPaise: number;
  addOns: Array<{ id: string; name: string; amountPaise: number }>;
  addOnsPaise: number;
  subtotalPaise: number;
  coupon: {
    code: string;
    applied: boolean;
    discountPaise: number;
    rejectionReason: string | null;
  } | null;
  discountPaise: number;
  taxPaise: number;
  serviceFeePaise: number;
  totalPaise: number;
  amountDueNow: number;
  amountDueLater: number;
}

export const couponCodeSchema = z
  .string()
  .trim()
  .min(3)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, 'Coupon code may only contain letters, numbers, - and _');

export const createCouponSchema = z.object({
  code: couponCodeSchema,
  farmhouseId: uuidSchema.optional().nullable(),
  discountType: z.nativeEnum(DiscountType),
  discountValue: z.number().int().min(1).max(10_000_000),
  maxDiscountPaise: z.number().int().min(1).max(100_000_000).optional().nullable(),
  minBookingPaise: z.number().int().min(1).max(100_000_000).optional().nullable(),
  usageLimit: z.number().int().min(1).max(1_000_000).optional().nullable(),
  validFrom: isoDateSchema.optional().nullable(),
  validUntil: isoDateSchema.optional().nullable(),
  isActive: z.boolean().default(true),
});

export const updateCouponSchema = createCouponSchema
  .omit({ code: true, farmhouseId: true })
  .partial()
  .extend({
    code: couponCodeSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const listCouponsQuerySchema = paginationQuerySchema.extend({
  farmhouseId: uuidSchema.optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().trim().max(100).optional(),
});

export type CreateCouponInput = z.infer<typeof createCouponSchema>;
export type UpdateCouponInput = z.infer<typeof updateCouponSchema>;
export type ListCouponsQuery = z.infer<typeof listCouponsQuerySchema>;
export type CreatePriceRuleInput = z.infer<typeof createPriceRuleSchema>;
export type UpdatePriceRuleInput = z.infer<typeof updatePriceRuleSchema>;
export type CreateDateBlockInput = z.infer<typeof createDateBlockSchema>;
export type CalendarRangeQuery = z.infer<typeof calendarRangeQuerySchema>;
export type UpdateFarmhouseBookingSettingsInput = z.infer<
  typeof updateFarmhouseBookingSettingsSchema
>;
export type CreateHoldV2Input = z.infer<typeof createHoldV2Schema>;
export type SlotUsageInput = z.infer<typeof slotUsageInputSchema>;
export type CreateDayUseSlotInput = z.infer<typeof createDayUseSlotSchema>;
export type UpdateDayUseSlotInput = z.infer<typeof updateDayUseSlotSchema>;
