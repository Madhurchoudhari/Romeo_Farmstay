import { z } from 'zod';
import { PermissionKey } from '../enums.js';
import { strongPasswordSchema } from './auth.js';
import { paginationQuerySchema, uuidSchema } from './common.js';

export const createAdminUserSchema = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
  // Optional — if omitted the API generates a temporary password shown once in the response
  password: strongPasswordSchema.optional(),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(20).optional(),
  farmhouseIds: z.array(uuidSchema).min(0).optional(),
});

export const assignAdminFarmhousesSchema = z.object({
  // Empty array + replaceExisting=true removes all assignments
  farmhouseIds: z.array(uuidSchema).default([]),
  replaceExisting: z.boolean().default(false),
});

export const updateAdminStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().min(2).max(500).optional(),
});

export const updateAdminUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(255).toLowerCase().optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  password: strongPasswordSchema.optional(),
});

export const deleteAdminUserSchema = z.object({
  reason: z.string().trim().min(2).max(500).optional(),
});

export const listAdminUsersQuerySchema = paginationQuerySchema.extend({
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().trim().max(100).optional(),
});

export type CreateAdminUserInput = z.infer<typeof createAdminUserSchema>;
export type AssignAdminFarmhousesInput = z.infer<typeof assignAdminFarmhousesSchema>;
export type UpdateAdminStatusInput = z.infer<typeof updateAdminStatusSchema>;
export type UpdateAdminUserInput = z.infer<typeof updateAdminUserSchema>;
export type DeleteAdminUserInput = z.infer<typeof deleteAdminUserSchema>;
export type ListAdminUsersQuery = z.infer<typeof listAdminUsersQuerySchema>;

// ---------------------------------------------------------------------------
// Farmhouse staff & custom roles
// ---------------------------------------------------------------------------

export const staffRoleNameSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9_]{1,30}$/, 'Use uppercase letters, numbers and underscores');

export const createStaffRoleSchema = z.object({
  name: staffRoleNameSchema,
  description: z.string().trim().max(255).optional(),
  permissions: z.array(z.nativeEnum(PermissionKey)).default([]),
});

export const updateStaffRoleSchema = z.object({
  name: staffRoleNameSchema.optional(),
  description: z.string().trim().max(255).nullable().optional(),
  permissions: z.array(z.nativeEnum(PermissionKey)).optional(),
});

export const createStaffMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255).toLowerCase(),
  password: strongPasswordSchema,
  phone: z.string().trim().max(20).optional(),
  roleId: uuidSchema,
});

export const updateStaffMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(255).toLowerCase().optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  password: strongPasswordSchema.optional(),
  roleId: uuidSchema.optional(),
  isActive: z.boolean().optional(),
});

export type CreateStaffRoleInput = z.infer<typeof createStaffRoleSchema>;
export type UpdateStaffRoleInput = z.infer<typeof updateStaffRoleSchema>;
export type CreateStaffMemberInput = z.infer<typeof createStaffMemberSchema>;
export type UpdateStaffMemberInput = z.infer<typeof updateStaffMemberSchema>;

// ---------------------------------------------------------------------------
// Settlements (superadmin collects from customer, settles net to farmhouse)
// ---------------------------------------------------------------------------

export const createManualBookingSchema = z
  .object({
    farmhouseId: uuidSchema,
    customerName: z.string().trim().min(2).max(120),
    customerPhone: z.string().trim().max(20).optional(),
    customerEmail: z.string().trim().email().max(255).toLowerCase().optional(),
    // Overnight stay dates — optional when slotUsages are provided (day-use)
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    guestCount: z.number().int().min(1).max(50).default(2),
    amountRupees: z.number().min(0).max(10_000_000).optional(),
    // When true, booking stays unpaid until a payment link is settled online
    paymentPending: z.boolean().optional(),
    // Day-use slot bookings (walk-in half-day / full-day)
    slotUsages: z
      .array(z.object({ slotId: uuidSchema, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
      .max(60)
      .optional(),
  })
  .superRefine((v, ctx) => {
    const hasSlots = (v.slotUsages?.length ?? 0) > 0;
    if (!hasSlots && (!v.checkIn || !v.checkOut)) {
      ctx.addIssue({ code: 'custom', message: 'Check-in and check-out dates are required' });
    }
  });

export const createPaymentLinkSchema = z.object({
  farmhouseId: uuidSchema.optional(),
  bookingId: uuidSchema.optional(),
  amountRupees: z.number().min(1).max(10_000_000),
  note: z.string().trim().max(200).optional(),
  guestName: z.string().trim().max(120).optional(),
  guestPhone: z.string().trim().max(20).optional(),
  expiresInHours: z.number().int().min(1).max(24 * 30).optional(),
});

export const listPaymentLinksQuerySchema = z.object({
  farmhouseId: uuidSchema.optional(),
  status: z.enum(['ACTIVE', 'PAID', 'CANCELLED', 'ALL']).default('ALL'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const settlementQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  farmhouseId: uuidSchema.optional(),
  status: z.enum(['PENDING', 'SETTLED', 'ALL']).default('ALL'),
});

export const settleBookingSchema = z.object({
  method: z.enum(['UPI', 'BANK_TRANSFER', 'CASH', 'OTHER']).optional(),
  reference: z.string().trim().max(128).optional(),
  notes: z.string().trim().max(500).optional(),
  commissionPercent: z.number().min(0).max(100).optional(),
});

export const setFarmhouseCommissionSchema = z.object({
  percent: z.number().min(0).max(100).nullable(),
});

export type SettlementQuery = z.infer<typeof settlementQuerySchema>;
export type SettleBookingInput = z.infer<typeof settleBookingSchema>;
export type SetFarmhouseCommissionInput = z.infer<typeof setFarmhouseCommissionSchema>;
export type CreateManualBookingInput = z.infer<typeof createManualBookingSchema>;
export type CreatePaymentLinkInput = z.infer<typeof createPaymentLinkSchema>;
export type ListPaymentLinksQuery = z.infer<typeof listPaymentLinksQuerySchema>;
