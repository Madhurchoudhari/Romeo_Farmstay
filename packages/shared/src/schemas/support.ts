import { z } from 'zod';
import { uuidSchema } from './common.js';

export const supportTicketCategorySchema = z.enum([
  'BOOKING',
  'PAYMENT',
  'FARMHOUSE',
  'ACCOUNT',
  'OTHER',
]);

export const supportTicketStatusSchema = z.enum([
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
]);

export const createSupportTicketSchema = z.object({
  category: supportTicketCategorySchema,
  subject: z.string().trim().min(3, 'Subject is too short').max(200),
  message: z.string().trim().min(10, 'Please describe the issue in at least 10 characters').max(5000),
  farmhouseId: uuidSchema.optional(),
  reporterName: z.string().trim().max(120).optional(),
  reporterPhone: z.string().trim().max(20).optional(),
  reporterEmail: z.string().trim().email().max(255).optional(),
});

export const updateSupportTicketSchema = z
  .object({
    status: supportTicketStatusSchema.optional(),
    resolutionNote: z.string().trim().max(2000).optional(),
  })
  .refine((v) => v.status !== undefined || v.resolutionNote !== undefined, {
    message: 'Provide status or resolutionNote',
  });

export const supportTicketsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: supportTicketStatusSchema.optional(),
  category: supportTicketCategorySchema.optional(),
});

export type CreateSupportTicketInput = z.infer<typeof createSupportTicketSchema>;
export type UpdateSupportTicketInput = z.infer<typeof updateSupportTicketSchema>;
export type SupportTicketsQuery = z.infer<typeof supportTicketsQuerySchema>;
export type SupportTicketCategory = z.infer<typeof supportTicketCategorySchema>;
export type SupportTicketStatus = z.infer<typeof supportTicketStatusSchema>;
