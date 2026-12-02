import { z } from 'zod';
import type { AvailabilityStatus, UnavailableReason } from '../enums.js';
import { isoDateSchema, paginationQuerySchema, uuidSchema } from './common.js';

export const publicSearchQuerySchema = paginationQuerySchema.extend({
  location: z.string().trim().min(1).max(120).optional(),
  check_in: isoDateSchema,
  check_out: isoDateSchema,
  guests: z.coerce.number().int().min(1).max(200),
  sort: z.enum(['recommended', 'price_asc', 'price_desc']).default('recommended'),
});

export const publicQuoteQuerySchema = z.object({
  check_in: isoDateSchema,
  check_out: isoDateSchema,
  guests: z.coerce.number().int().min(1).max(200),
  coupon: z.string().trim().min(1).max(64).optional(),
  add_ons: z
    .string()
    .trim()
    .optional()
    .transform((val) =>
      val
        ? val
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : []
    )
    .pipe(z.array(uuidSchema)),
});

export interface NearbySuggestion {
  check_in: string;
  check_out: string;
  nights: number;
  shift_days: number;
}

export interface SearchFarmhouseItem {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state: string | null;
  maxGuests: number;
  allowExtraGuests: boolean;
  extraGuestLimit: number;
  minNights: number;
  maxNights: number;
  bookingMode: string;
  availability_status: AvailabilityStatus;
  unavailable_reason: UnavailableReason | null;
  starting_price_paise: number | null;
  total_quote_paise: number | null;
  currency: string;
  suggestion: NearbySuggestion | null;
}

export type PublicSearchQuery = z.infer<typeof publicSearchQuerySchema>;
export type PublicQuoteQuery = z.infer<typeof publicQuoteQuerySchema>;
