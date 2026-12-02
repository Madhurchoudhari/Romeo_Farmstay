import type { RegisterDeviceTokenInput } from '@romeo/shared';
import { conflict } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from './audit.service.js';

export class DeviceTokenService {
  /**
   * Registers or rotates a push token for an authenticated user.
   * Retires any older active token for the same (userId, deviceId) so NOTIF-02 rotation is clean.
   */
  static async registerToken(
    userId: string,
    input: RegisterDeviceTokenInput,
    meta: { ipAddress: string; correlationId?: string }
  ) {
    return prisma.$transaction(async (tx) => {
      const existingToken = await tx.deviceToken.findUnique({
        where: { token: input.token },
        select: { userId: true, isActive: true },
      });
      if (existingToken && existingToken.isActive && existingToken.userId !== userId) {
        throw conflict('Device token is already registered to another account');
      }

      await tx.deviceToken.updateMany({
        where: {
          userId,
          deviceId: input.deviceId,
          token: { not: input.token },
          isActive: true,
        },
        data: { isActive: false },
      });

      const saved = await tx.deviceToken.upsert({
        where: { token: input.token },
        update: {
          userId,
          platform: input.platform,
          deviceId: input.deviceId,
          isActive: true,
          lastSeenAt: new Date(),
        },
        create: {
          userId,
          token: input.token,
          platform: input.platform,
          deviceId: input.deviceId,
          isActive: true,
          lastSeenAt: new Date(),
        },
      });

      await recordAuditLog(
        {
          actorId: userId,
          action: 'DEVICE_TOKEN_REGISTERED',
          entityType: 'device_token',
          entityId: saved.id,
          afterState: { platform: saved.platform, deviceId: saved.deviceId },
          ipAddress: meta.ipAddress,
          correlationId: meta.correlationId,
        },
        tx
      );

      return saved;
    });
  }

  static async unregisterToken(
    userId: string,
    token: string,
    meta: { ipAddress: string; correlationId?: string }
  ): Promise<void> {
    await prisma.deviceToken.updateMany({
      where: { userId, token, isActive: true },
      data: { isActive: false },
    });

    await recordAuditLog({
      actorId: userId,
      action: 'DEVICE_TOKEN_UNREGISTERED',
      entityType: 'device_token',
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  static async deactivateTokenByValue(token: string): Promise<void> {
    await prisma.deviceToken.updateMany({
      where: { token, isActive: true },
      data: { isActive: false },
    });
  }
}
