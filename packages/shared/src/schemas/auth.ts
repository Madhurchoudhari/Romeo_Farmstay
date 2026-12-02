import { z } from 'zod';

export const adminLoginSchema = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(8).max(128),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20).max(512),
});

export const logoutSchema = z.object({
  refreshToken: z.string().min(20).max(512).optional(),
  allSessions: z.boolean().optional().default(false),
});

export const otpRequestSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{7,14}$/, 'Invalid E.164 phone number'),
});

export const otpVerifySchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{7,14}$/, 'Invalid E.164 phone number'),
  otp: z.string().trim().regex(/^\d{4,8}$/, 'Invalid OTP format'),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type LogoutInput = z.infer<typeof logoutSchema>;
export type OtpRequestInput = z.infer<typeof otpRequestSchema>;
export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;
