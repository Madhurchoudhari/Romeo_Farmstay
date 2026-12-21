import { z } from 'zod';
import { BookingMode } from '../enums.js';
import { paginationQuerySchema, uuidSchema } from './common.js';
import type { DayUseSlotInfo } from './pricing.js';

const timeHHMMSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24h)');

export const propertyTypeSchema = z.enum(['VILLA', 'COTTAGE', 'FARMHOUSE', 'TENT']);
export type PropertyType = z.infer<typeof propertyTypeSchema>;

export const mealPackageSchema = z.object({
  name: z.string().trim().min(2).max(120),
  pricePaise: z.number().int().min(0).max(100_000_000).optional(),
  description: z.string().trim().max(500).optional(),
});

export const foodInfoSchema = z.object({
  cookAvailable: z.boolean().optional(),
  vegOnly: z.boolean().optional(),
  outsideFoodAllowed: z.boolean().optional(),
  mealPackages: z.array(mealPackageSchema).max(20).optional(),
  notes: z.string().trim().max(1000).optional(),
});
export type FoodInfo = z.infer<typeof foodInfoSchema>;

export const hostInfoSchema = z.object({
  name: z.string().trim().max(120).optional(),
  role: z.string().trim().max(80).optional(),
  photoUrl: z.string().trim().url().max(1024).optional(),
  responseTime: z.string().trim().max(60).optional(),
  languages: z.array(z.string().trim().min(2).max(40)).max(10).optional(),
});
export type HostInfo = z.infer<typeof hostInfoSchema>;

export const locationInfoSchema = z.object({
  nearbyPlaces: z.array(z.string().trim().min(2).max(160)).max(20).optional(),
  directionsNote: z.string().trim().max(1000).optional(),
  lastMilesNote: z.string().trim().max(500).optional(),
});
export type LocationInfo = z.infer<typeof locationInfoSchema>;

export const faqItemSchema = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(1).max(2000),
});
export type FaqItem = z.infer<typeof faqItemSchema>;

export const createFarmhouseSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case'),
  description: z.string().trim().max(5000).optional(),
  locationId: uuidSchema.optional(),
  addressLine1: z.string().trim().max(255).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  contactPhone: z.string().trim().max(20).optional(),
  contactEmail: z.string().trim().email().max(255).optional(),
  timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  bookingMode: z.nativeEnum(BookingMode).default(BookingMode.INSTANT),
  maxGuests: z.number().int().min(1).max(200),
  baseGuests: z.number().int().min(1).max(200).optional(),
  bedrooms: z.number().int().min(0).max(100).default(1),
  bathrooms: z.number().int().min(0).max(100).default(1),
  beds: z.number().int().min(0).max(100).default(0),
  propertyType: propertyTypeSchema.optional(),
  highlights: z.array(z.string().trim().min(2).max(200)).max(12).optional(),
  foodInfo: foodInfoSchema.optional(),
  hostInfo: hostInfoSchema.optional(),
  locationInfo: locationInfoSchema.optional(),
  bestFor: z.array(z.string().trim().min(2).max(40)).max(10).optional(),
  seasonalTag: z.string().trim().max(60).optional(),
  faqs: z.array(faqItemSchema).max(30).optional(),
  checkInTime: timeHHMMSchema.default('14:00'),
  checkOutTime: timeHHMMSchema.default('11:00'),
  minNights: z.number().int().min(1).max(30).default(1),
  isActive: z.boolean().default(true),
  isPublished: z.boolean().default(false),
});

export const updateFarmhouseSchema = createFarmhouseSchema.partial();

/**
 * Farmhouse Admin may only edit operational profile fields.
 * Super Admin-controlled fields (slug, isActive, isPublished, timezone, locationId) are excluded.
 */
export const updateOwnFarmhouseSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(5000).optional(),
    addressLine1: z.string().trim().max(255).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    pincode: z.string().trim().max(20).optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    contactPhone: z.string().trim().max(20).optional(),
    contactEmail: z.string().trim().email().max(255).optional(),
    maxGuests: z.number().int().min(1).max(200).optional(),
    baseGuests: z.number().int().min(1).max(200).optional(),
    bedrooms: z.number().int().min(0).max(100).optional(),
    bathrooms: z.number().int().min(0).max(100).optional(),
    beds: z.number().int().min(0).max(100).optional(),
    propertyType: propertyTypeSchema.nullable().optional(),
    highlights: z.array(z.string().trim().min(2).max(200)).max(12).nullable().optional(),
    foodInfo: foodInfoSchema.nullable().optional(),
    hostInfo: hostInfoSchema.nullable().optional(),
    locationInfo: locationInfoSchema.nullable().optional(),
    bestFor: z.array(z.string().trim().min(2).max(40)).max(10).nullable().optional(),
    seasonalTag: z.string().trim().max(60).nullable().optional(),
    faqs: z.array(faqItemSchema).max(30).nullable().optional(),
    checkInTime: timeHHMMSchema.optional(),
    checkOutTime: timeHHMMSchema.optional(),
    minNights: z.number().int().min(1).max(30).optional(),
  })
  .strict();

export const listFarmhousesQuerySchema = paginationQuerySchema.extend({
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  isPublished: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().trim().max(100).optional(),
});

export type CreateFarmhouseInput = z.infer<typeof createFarmhouseSchema>;
export type UpdateFarmhouseInput = z.infer<typeof updateFarmhouseSchema>;
export type UpdateOwnFarmhouseInput = z.infer<typeof updateOwnFarmhouseSchema>;
export type ListFarmhousesQuery = z.infer<typeof listFarmhousesQuerySchema>;

export const publicFarmhouseSlugSchema = z.object({
  slug: z.string().trim().min(1).max(160),
});

export interface PublicFarmhouseMedia {
  id: string;
  url: string;
  mediaType: string;
  caption: string | null;
  sortOrder: number;
}

export interface PublicFarmhouseAmenity {
  id: string;
  name: string;
  slug: string;
  category: string | null;
  icon: string | null;
}

export const setFarmhouseAmenitiesSchema = z.object({
  amenityIds: z.array(uuidSchema).max(100),
});
export type SetFarmhouseAmenitiesInput = z.infer<typeof setFarmhouseAmenitiesSchema>;

export const cancellationRulesSchema = z.object({
  freeCancellationHoursBeforeCheckIn: z.number().int().min(0).max(24 * 60).optional(),
  lateFeePercent: z.number().int().min(0).max(100).optional(),
  noShowFeePercent: z.number().int().min(0).max(100).optional(),
});
export type CancellationRules = z.infer<typeof cancellationRulesSchema>;

export const updateFarmhousePolicySchema = z.object({
  houseRules: z.array(z.string().trim().min(1).max(300)).max(30).optional(),
  cancellationRules: cancellationRulesSchema.optional(),
});
export type UpdateFarmhousePolicyInput = z.infer<typeof updateFarmhousePolicySchema>;

export interface PublicFarmhousePolicy {
  version: number;
  cancellationRules: Record<string, unknown> | null;
  houseRules: unknown;
}

export interface PublicFarmhouseDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  city: string | null;
  state: string | null;
  addressLine1: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  contactPhone: string | null;
  timezone: string;
  bookingMode: string;
  maxGuests: number;
  baseGuests: number | null;
  bedrooms: number;
  bathrooms: number;
  beds: number;
  propertyType: string | null;
  highlights: string[] | null;
  foodInfo: FoodInfo | null;
  hostInfo: HostInfo | null;
  locationInfo: LocationInfo | null;
  bestFor: string[] | null;
  seasonalTag: string | null;
  faqs: FaqItem[] | null;
  checkInTime: string;
  checkOutTime: string;
  minNights: number;
  maxNights: number;
  bookingHorizonDays: number;
  allowExtraGuests: boolean;
  extraGuestLimit: number;
  extraGuestChargePaise: number;
  starting_price_paise: number | null;
  currency: string;
  media: PublicFarmhouseMedia[];
  amenities: PublicFarmhouseAmenity[];
  policy: PublicFarmhousePolicy | null;
  dayUseSlots: DayUseSlotInfo[];
}

export type FarmhouseCalendarDayStatus =
  | 'past'
  | 'available'
  | 'booked'
  | 'blocked';

export interface FarmhouseCalendarSlotDay {
  slotId: string;
  name: string;
  startTime: string;
  endTime: string;
  pricePaise: number;
  status: FarmhouseCalendarDayStatus;
}

export interface FarmhouseCalendarDay {
  date: string;
  status: FarmhouseCalendarDayStatus;
  slots?: FarmhouseCalendarSlotDay[];
}

export interface FarmhouseCalendar {
  from: string;
  to: string;
  days: FarmhouseCalendarDay[];
}
