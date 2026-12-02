import { z } from 'zod';
import { uuidSchema } from './common.js';

export const checkoutSchema = z.object({
  holdId: uuidSchema,
  name: z.string().trim().min(2).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{7,14}$/, 'Invalid E.164 phone number'),
  email: z.string().trim().email().max(255).optional(),
  couponCode: z.string().trim().min(1).max(64).optional(),
  addOnIds: z.array(uuidSchema).default([]),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const adminApproveBookingSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export const adminRejectBookingSchema = z.object({
  reason: z.string().trim().min(2, 'Rejection reason is required').max(500),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().min(2).max(500).optional(),
});

export const adminCancelBookingSchema = z.object({
  reason: z.string().trim().min(2, 'Cancellation reason is required').max(500),
});

export const offlinePaymentSchema = z.object({
  amountPaise: z.number().int().min(1).max(100_000_000),
  mode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CARD_POS']),
  reference: z.string().trim().min(2).max(128),
});

export const initiateRefundSchema = z.object({
  amountPaise: z.number().int().min(1).max(100_000_000).optional(),
  reason: z.string().trim().min(2).max(500),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type AdminApproveBookingInput = z.infer<typeof adminApproveBookingSchema>;
export type AdminRejectBookingInput = z.infer<typeof adminRejectBookingSchema>;
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
export type AdminCancelBookingInput = z.infer<typeof adminCancelBookingSchema>;
export type OfflinePaymentInput = z.infer<typeof offlinePaymentSchema>;
export type InitiateRefundInput = z.infer<typeof initiateRefundSchema>;
