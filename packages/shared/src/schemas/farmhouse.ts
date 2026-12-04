import { z } from 'zod';
import { BookingMode } from '../enums.js';
import { paginationQuerySchema, uuidSchema } from './common.js';

const timeHHMMSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be HH:MM (24h)');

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
    contactPhone: z.string().trim().max(20).optional(),
    contactEmail: z.string().trim().email().max(255).optional(),
    maxGuests: z.number().int().min(1).max(200).optional(),
    baseGuests: z.number().int().min(1).max(200).optional(),
    bedrooms: z.number().int().min(0).max(100).optional(),
    bathrooms: z.number().int().min(0).max(100).optional(),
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
}
