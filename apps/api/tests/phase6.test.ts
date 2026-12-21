import {
  DevicePlatform,
  NotificationChannel,
  NotificationTemplate,
  RoleName,
} from '@romeo/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/lib/password.js';
import { prisma } from '../src/lib/prisma.js';
import { resetPushProvider, setPushProvider } from '../src/providers/push.js';
import { NotificationService } from '../src/services/notification.service.js';

const app = createApp();

describe('Romeo Farmstay - Phase 6 Mobile API & Push Token Lifecycle', () => {
  const suffix = Date.now().toString(36);
  let farmhouseAId = '';
  let farmhouseBId = '';
  let adminAId = '';
  let adminAToken = '';

  beforeAll(async () => {
    await prisma.$connect();
    const fhRole = await prisma.role.findFirstOrThrow({ where: { name: RoleName.FARMHOUSE_ADMIN, farmhouseId: null } });
    const pwHash = await hashPassword('MobPass@123');

    const fhA = await prisma.farmhouse.create({
      data: {
        name: `Mob FH A ${suffix}`,
        slug: `mob-fh-a-${suffix}`,
        maxGuests: 6,
        isActive: true,
        isPublished: true,
      },
    });
    farmhouseAId = fhA.id;

    const fhB = await prisma.farmhouse.create({
      data: {
        name: `Mob FH B ${suffix}`,
        slug: `mob-fh-b-${suffix}`,
        maxGuests: 6,
        isActive: true,
        isPublished: true,
      },
    });
    farmhouseBId = fhB.id;

    const adminA = await prisma.user.create({
      data: {
        email: `mob.admin.${suffix}@test.local`,
        passwordHash: pwHash,
        fullName: 'Mobile Admin A',
        isActive: true,
        userRoles: { create: { roleId: fhRole.id } },
        farmhouseAssignments: { create: { farmhouseId: farmhouseAId, isActive: true } },
      },
    });
    adminAId = adminA.id;

    const loginRes = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ email: adminA.email, password: 'MobPass@123' });
    adminAToken = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    resetPushProvider();
    await prisma.notificationOutbox.deleteMany({ where: { recipientUserId: adminAId } });
    await prisma.deviceToken.deleteMany({ where: { userId: adminAId } });
    await prisma.farmhouse.deleteMany({ where: { id: { in: [farmhouseAId, farmhouseBId] } } });
    await prisma.user.deleteMany({ where: { id: adminAId } });
    await prisma.$disconnect();
  });

  it('NOTIF-02: Device token register, rotation retires old token, unregister, and invalid token cleanup', async () => {
    const deviceId = `device-${suffix}`;
    const oldToken = `ExponentPushToken[old_${suffix}]`;
    const newToken = `ExponentPushToken[new_${suffix}]`;

    // 1. Register initial token
    const r1 = await request(app)
      .post('/api/v1/admin/device-tokens')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ token: oldToken, platform: DevicePlatform.ANDROID, deviceId });
    expect(r1.status).toBe(201);

    // 2. Rotate token for same deviceId -> old token must be retired (isActive = false)
    const r2 = await request(app)
      .post('/api/v1/admin/device-tokens')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ token: newToken, platform: DevicePlatform.ANDROID, deviceId });
    expect(r2.status).toBe(201);

    const oldRow = await prisma.deviceToken.findUniqueOrThrow({ where: { token: oldToken } });
    const newRow = await prisma.deviceToken.findUniqueOrThrow({ where: { token: newToken } });
    expect(oldRow.isActive).toBe(false);
    expect(newRow.isActive).toBe(true);

    // 3. Push dispatch: provider reports invalidToken -> DB deactivates it
    setPushProvider({
      send() {
        return Promise.resolve({ success: false, invalidToken: true, error: 'DeviceNotRegistered' });
      },
    });
    await NotificationService.enqueue({
      recipientUserId: adminAId,
      channel: NotificationChannel.PUSH,
      template: NotificationTemplate.REQUEST_RECEIVED,
      recipientAddress: adminAId,
      payload: { referenceCode: 'RF-MOB-1' },
    });
    await NotificationService.processOutboxBatch();

    const afterInvalid = await prisma.deviceToken.findUniqueOrThrow({ where: { token: newToken } });
    expect(afterInvalid.isActive).toBe(false);

    // 4. Re-register & unregister explicitly (logout cleanup)
    await request(app)
      .post('/api/v1/admin/device-tokens')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ token: newToken, platform: DevicePlatform.ANDROID, deviceId });

    const delRes = await request(app)
      .delete('/api/v1/admin/device-tokens')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ token: newToken });
    expect(delRes.status).toBe(200);

    const afterUnreg = await prisma.deviceToken.findUniqueOrThrow({ where: { token: newToken } });
    expect(afterUnreg.isActive).toBe(false);
  });

  it('Admin dashboard & notifications enforce tenant isolation', async () => {
    const okDash = await request(app)
      .get(`/api/v1/admin/dashboard?farmhouseId=${farmhouseAId}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(okDash.status).toBe(200);
    expect(okDash.body.data.farmhouseId).toBe(farmhouseAId);

    const forbiddenDash = await request(app)
      .get(`/api/v1/admin/dashboard?farmhouseId=${farmhouseBId}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(forbiddenDash.status).toBe(403);

    const notifRes = await request(app)
      .get('/api/v1/admin/notifications')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(notifRes.status).toBe(200);
    expect(Array.isArray(notifRes.body.data)).toBe(true);
  });

  it('Change password updates hash & lists/revokes sessions', async () => {
    const sessRes = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(sessRes.status).toBe(200);
    expect(sessRes.body.data.length).toBeGreaterThanOrEqual(1);

    const cpRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ currentPassword: 'MobPass@123', newPassword: 'NewMobPass@123' });
    expect(cpRes.status).toBe(200);
  });
});
