import { z } from 'zod';
import { strongPasswordSchema } from './auth.js';
import { paginationQuerySchema, uuidSchema } from './common.js';

export const createAdminUserSchema = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
  password: strongPasswordSchema,
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(20).optional(),
  farmhouseIds: z.array(uuidSchema).min(0).optional(),
});

export const assignAdminFarmhousesSchema = z.object({
  farmhouseIds: z.array(uuidSchema).min(1, 'At least one farmhouseId is required'),
  replaceExisting: z.boolean().default(false),
});

export const updateAdminStatusSchema = z.object({
  isActive: z.boolean(),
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
export type ListAdminUsersQuery = z.infer<typeof listAdminUsersQuerySchema>;
