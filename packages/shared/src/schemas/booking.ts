import { z } from 'zod';
import { BookingState, PaymentState } from '../enums.js';
import { isoDateSchema, paginationQuerySchema, uuidSchema } from './common.js';

export const listBookingsQuerySchema = paginationQuerySchema.extend({
  farmhouseId: uuidSchema.optional(),
  bookingState: z.nativeEnum(BookingState).optional(),
  paymentState: z.nativeEnum(PaymentState).optional(),
  checkInFrom: isoDateSchema.optional(),
  checkInTo: isoDateSchema.optional(),
  search: z.string().trim().max(100).optional(),
});

export const createInventoryHoldSchema = z.object({
  farmhouseId: uuidSchema,
  checkIn: isoDateSchema,
  checkOut: isoDateSchema,
  guestCount: z.number().int().min(1).max(200),
});

export const listCustomerBookingsQuerySchema = paginationQuerySchema.extend({
  bookingState: z.nativeEnum(BookingState).optional(),
  paymentState: z.nativeEnum(PaymentState).optional(),
});

export const updateCustomerProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    city: z.string().trim().max(100).nullable().optional(),
  })
  .strict();

export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type ListCustomerBookingsQuery = z.infer<typeof listCustomerBookingsQuerySchema>;
export type UpdateCustomerProfileInput = z.infer<typeof updateCustomerProfileSchema>;
export type CreateInventoryHoldInput = z.infer<typeof createInventoryHoldSchema>;
