import { z } from 'zod';
import { DevicePlatform } from '../enums.js';
import { strongPasswordSchema } from './auth.js';

export const registerDeviceTokenSchema = z.object({
  token: z.string().trim().min(10).max(512),
  platform: z.nativeEnum(DevicePlatform),
  deviceId: z.string().trim().min(2).max(128),
});

export const unregisterDeviceTokenSchema = z.object({
  token: z.string().trim().min(10).max(512),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: strongPasswordSchema,
});

export type RegisterDeviceTokenInput = z.infer<typeof registerDeviceTokenSchema>;
export type UnregisterDeviceTokenInput = z.infer<typeof unregisterDeviceTokenSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
