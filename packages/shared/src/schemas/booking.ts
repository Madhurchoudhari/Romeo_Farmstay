import { z } from 'zod';
import { BookingState, PaymentState } from '../enums.js';
import { isoDateSchema, paginationQuerySchema, uuidSchema } from './common.js';

export const listBookingsQuerySchema = paginationQuerySchema.extend({
  farmhouseId: uuidSchema.optional(),
  bookingState: z.nativeEnum(BookingState).optional(),
  paymentState: z.nativeEnum(PaymentState).optional(),
  checkInFrom: isoDateSchema.optional(),
  checkInTo: isoDateSchema.optional(),
});

export const createInventoryHoldSchema = z.object({
  farmhouseId: uuidSchema,
  checkIn: isoDateSchema,
  checkOut: isoDateSchema,
  guestCount: z.number().int().min(1).max(200),
});

export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type CreateInventoryHoldInput = z.infer<typeof createInventoryHoldSchema>;
