import crypto from 'node:crypto';
import {
  ErrorCode,
  RoleName,
  type AdminLoginInput,
  type ChangePasswordInput,
  type LogoutInput,
  type OtpRequestInput,
  type OtpVerifyInput,
  type RefreshTokenInput,
} from '@romeo/shared';
import { env } from '../config/env.js';
import { badRequest, conflict, notFound, tooManyRequests, unauthorized } from '../lib/errors.js';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../lib/jwt.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';
import { smsProvider } from '../providers/sms.js';
import { recordAuditLog } from './audit.service.js';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: {
    id: string;
    email: string | null;
    phone: string | null;
    fullName: string;
    roles: string[];
    permissions: string[];
  };
}

type UserRolesPayload = {
  userRoles: Array<{
    role: {
      name: string;
      rolePermissions?: Array<{ permission: { key: string } }>;
    };
  }>;
};

const USER_ROLES_INCLUDE = {
  userRoles: {
    include: {
      role: { include: { rolePermissions: { include: { permission: true } } } },
    },
  },
} as const;

function rolesAndPermissions(user: UserRolesPayload): { roles: string[]; permissions: string[] } {
  const permissionSet = new Set<string>();
  for (const ur of user.userRoles) {
    for (const rp of ur.role.rolePermissions ?? []) {
      permissionSet.add(rp.permission.key);
    }
  }
  return {
    roles: user.userRoles.map((ur) => ur.role.name),
    permissions: Array.from(permissionSet),
  };
}

function parseRefreshExpiryDate(): Date {
  // Default 7 days if non-numeric suffix
  const match = /^(\d+)([dhm])$/.exec(env.JWT_REFRESH_EXPIRES_IN);
  const now = Date.now();
  if (!match) {
    return new Date(now + 7 * 24 * 60 * 60 * 1000);
  }
  const value = Number(match[1]);
  const unit = match[2];
  const multiplier =
    unit === 'd' ? 24 * 60 * 60 * 1000 : unit === 'h' ? 60 * 60 * 1000 : 60 * 1000;
  return new Date(now + value * multiplier);
}

// In-memory fallback for OTP when Redis is unavailable in isolated unit/integration tests
const memoryOtpStore = new Map<
  string,
  { hash: string; attempts: number; expiresAt: number; lastSentAt: number }
>();
const memoryRateWindow = new Map<string, { count: number; resetAt: number }>();

async function checkRateLimit(bucketKey: string, limit: number, windowSeconds = 3600): Promise<boolean> {
  const now = Date.now();
  try {
    if (redis.status === 'ready') {
      const count = await redis.incr(bucketKey);
      if (count === 1) {
        await redis.expire(bucketKey, windowSeconds);
      }
      return count <= limit;
    }
  } catch {
    // fallback below
  }

  const entry = memoryRateWindow.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    memoryRateWindow.set(bucketKey, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

async function getOtpCooldownRemaining(phone: string): Promise<number> {
  const key = `otp:${phone}`;
  const now = Date.now();
  try {
    if (redis.status === 'ready') {
      const raw = await redis.get(key);
      if (!raw) return 0;
      const parsed = JSON.parse(raw) as { lastSentAt?: number };
      if (!parsed.lastSentAt) return 0;
      const elapsedSec = Math.floor((now - parsed.lastSentAt) / 1000);
      return Math.max(0, env.OTP_RESEND_COOLDOWN_SECONDS - elapsedSec);
    }
  } catch {
    // fallback below
  }

  const entry = memoryOtpStore.get(key);
  if (!entry || entry.expiresAt <= now) return 0;
  const elapsedSec = Math.floor((now - entry.lastSentAt) / 1000);
  return Math.max(0, env.OTP_RESEND_COOLDOWN_SECONDS - elapsedSec);
}

async function storeOtp(phone: string, otpHash: string, ttlSeconds: number): Promise<void> {
  const key = `otp:${phone}`;
  const now = Date.now();
  try {
    if (redis.status === 'ready') {
      await redis.set(
        key,
        JSON.stringify({ hash: otpHash, attempts: 0, lastSentAt: now }),
        'EX',
        ttlSeconds
      );
      return;
    }
  } catch {
    // fallback below
  }
  memoryOtpStore.set(key, {
    hash: otpHash,
    attempts: 0,
    expiresAt: now + ttlSeconds * 1000,
    lastSentAt: now,
  });
}

async function consumeAndVerifyOtp(phone: string, otp: string): Promise<boolean> {
  const key = `otp:${phone}`;
  const candidateHash = hashToken(otp);

  try {
    if (redis.status === 'ready') {
      const raw = await redis.get(key);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as { hash: string; attempts: number; lastSentAt?: number };
      if (parsed.attempts >= env.OTP_MAX_ATTEMPTS) {
        await redis.del(key);
        return false;
      }
      if (parsed.hash !== candidateHash) {
        await redis.set(
          key,
          JSON.stringify({
            hash: parsed.hash,
            attempts: parsed.attempts + 1,
            lastSentAt: parsed.lastSentAt ?? Date.now(),
          }),
          'KEEPTTL'
        );
        return false;
      }
      await redis.del(key);
      return true;
    }
  } catch {
    // fallback below
  }

  const entry = memoryOtpStore.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    memoryOtpStore.delete(key);
    return false;
  }
  if (entry.attempts >= env.OTP_MAX_ATTEMPTS) {
    memoryOtpStore.delete(key);
    return false;
  }
  if (entry.hash !== candidateHash) {
    entry.attempts += 1;
    return false;
  }
  memoryOtpStore.delete(key);
  return true;
}

export function resetOtpStoresForTest(): void {
  memoryOtpStore.clear();
  memoryRateWindow.clear();
}

export class AuthService {
  static async loginAdmin(
    input: AdminLoginInput,
    meta: { ipAddress: string; userAgent?: string; correlationId?: string }
  ): Promise<AuthTokens> {
    const emailLockKey = `login_fail:email:${input.email}`;
    const emailWithinLimit = await checkRateLimit(emailLockKey, 10, 900);
    if (!emailWithinLimit) {
      await recordAuditLog({
        action: 'AUTH_LOGIN_LOCKED',
        entityType: 'user',
        afterState: { email: input.email },
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
      throw tooManyRequests('Too many login attempts. Please try again in 15 minutes.');
    }

    const user = await prisma.user.findUnique({
      where: { email: input.email },
      include: USER_ROLES_INCLUDE,
    });

    if (!user || !user.passwordHash) {
      throw unauthorized('Invalid email or password');
    }

    if (!user.isActive) {
      throw unauthorized('User account is disabled', ErrorCode.USER_DISABLED);
    }

    const { roles, permissions } = rolesAndPermissions(user);
    const isAdminRole = roles.some((r) => r !== RoleName.CUSTOMER);
    if (!isAdminRole) {
      throw unauthorized('Invalid email or password');
    }

    const validPassword = await verifyPassword(user.passwordHash, input.password);
    if (!validPassword) {
      await recordAuditLog({
        actorId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
      throw unauthorized('Invalid email or password');
    }

    // Clear failed attempt bucket on successful authentication
    memoryRateWindow.delete(emailLockKey);
    try {
      if (redis.status === 'ready') {
        await redis.del(emailLockKey);
      }
    } catch {
      // ignore redis cleanup error
    }

    return this.issueSessionTokens(
      {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        roles,
        permissions,
      },
      meta,
      'AUTH_LOGIN_SUCCESS'
    );
  }

  static async refreshTokens(
    input: RefreshTokenInput,
    meta: { ipAddress: string; userAgent?: string; correlationId?: string }
  ): Promise<AuthTokens> {
    let payload;
    try {
      payload = verifyRefreshToken(input.refreshToken);
    } catch {
      throw unauthorized('Invalid or expired refresh token');
    }

    const tokenHash = hashToken(input.refreshToken);
    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      include: {
        user: {
          include: USER_ROLES_INCLUDE,
        },
      },
    });

    if (
      session &&
      session.userId === payload.sub &&
      session.revokedAt === null &&
      session.refreshTokenHash !== tokenHash
    ) {
      // Refresh token reuse detected: revoke the session immediately
      await prisma.session.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      await recordAuditLog({
        actorId: session.userId,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        entityType: 'session',
        entityId: session.id,
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
      throw unauthorized('Session has been revoked due to token reuse', ErrorCode.SESSION_REVOKED);
    }

    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      session.refreshTokenHash !== tokenHash
    ) {
      throw unauthorized('Session has been revoked or expired', ErrorCode.SESSION_REVOKED);
    }

    if (!session.user.isActive) {
      throw unauthorized('User account is disabled', ErrorCode.USER_DISABLED);
    }

    const { roles, permissions } = rolesAndPermissions(session.user);

    // Rotate refresh token on existing session
    const newAccessToken = signAccessToken({
      sub: session.user.id,
      sessionId: session.id,
      roles,
    });
    const newRefreshToken = signRefreshToken({
      sub: session.user.id,
      sessionId: session.id,
    });

    await prisma.session.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: hashToken(newRefreshToken),
        expiresAt: parseRefreshExpiryDate(),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent ?? session.userAgent,
      },
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      user: {
        id: session.user.id,
        email: session.user.email,
        phone: session.user.phone,
        fullName: session.user.fullName,
        roles,
        permissions,
      },
    };
  }

  static async logout(
    userId: string,
    sessionId: string,
    input: LogoutInput,
    meta: { ipAddress: string; correlationId?: string }
  ): Promise<void> {
    if (input.allSessions) {
      await prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else {
      await prisma.session.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog({
      actorId: userId,
      action: input.allSessions ? 'AUTH_REVOKE_ALL_SESSIONS' : 'AUTH_LOGOUT',
      entityType: 'session',
      entityId: sessionId,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  static async changePassword(
    userId: string,
    currentSessionId: string,
    input: ChangePasswordInput,
    meta: { ipAddress: string; correlationId?: string }
  ): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.passwordHash) {
      throw notFound('User not found');
    }

    const ok = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!ok) {
      throw unauthorized('Current password is incorrect');
    }

    const newHash = await hashPassword(input.newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      });
      await tx.session.updateMany({
        where: { userId, id: { not: currentSessionId }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await recordAuditLog(
        {
          actorId: userId,
          action: 'AUTH_PASSWORD_CHANGED',
          entityType: 'user',
          entityId: userId,
          ipAddress: meta.ipAddress,
          correlationId: meta.correlationId,
        },
        tx
      );
    });
  }

  static async listSessions(userId: string) {
    return prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  static async revokeSessionById(
    userId: string,
    targetSessionId: string,
    meta: { ipAddress: string; correlationId?: string }
  ): Promise<void> {
    await prisma.session.updateMany({
      where: { id: targetSessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await recordAuditLog({
      actorId: userId,
      action: 'AUTH_SESSION_REVOKED',
      entityType: 'session',
      entityId: targetSessionId,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  static async requestCustomerOtp(
    input: OtpRequestInput,
    meta: { ipAddress: string; correlationId?: string }
  ): Promise<{ expiresInSeconds: number; resendCooldownSeconds: number }> {
    const cooldown = await getOtpCooldownRemaining(input.phone);
    if (cooldown > 0) {
      throw conflict(
        `Please wait ${cooldown} seconds before requesting a new OTP`,
        ErrorCode.RATE_LIMITED
      );
    }

    const [phoneAllowed, ipAllowed] = await Promise.all([
      checkRateLimit(`otp_rl:phone:${input.phone}`, env.OTP_PHONE_HOURLY_LIMIT),
      checkRateLimit(`otp_rl:ip:${meta.ipAddress}`, env.OTP_IP_HOURLY_LIMIT),
    ]);

    if (!phoneAllowed || !ipAllowed) {
      await recordAuditLog({
        action: 'AUTH_OTP_RATE_LIMITED',
        entityType: 'customer_otp',
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
      throw conflict('Too many OTP requests. Please try again later.', ErrorCode.RATE_LIMITED);
    }

    const otp = crypto
      .randomInt(0, 10 ** env.OTP_LENGTH)
      .toString()
      .padStart(env.OTP_LENGTH, '0');
    const otpHash = hashToken(otp);

    await storeOtp(input.phone, otpHash, env.OTP_TTL_SECONDS);
    await smsProvider.sendOtp(input.phone, otp, env.OTP_TTL_SECONDS);

    await recordAuditLog({
      action: 'AUTH_OTP_REQUESTED',
      entityType: 'customer_otp',
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return {
      expiresInSeconds: env.OTP_TTL_SECONDS,
      resendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  static async verifyCustomerOtp(
    input: OtpVerifyInput,
    meta: { ipAddress: string; userAgent?: string; correlationId?: string }
  ): Promise<AuthTokens> {
    const isDevBypass = Boolean(env.DEV_OTP_CODE) && input.otp === env.DEV_OTP_CODE;
    const valid = isDevBypass || (await consumeAndVerifyOtp(input.phone, input.otp));
    if (!valid) {
      throw badRequest('Invalid or expired OTP');
    }

    let user = await prisma.user.findUnique({
      where: { phone: input.phone },
      include: USER_ROLES_INCLUDE,
    });

    if (!user) {
      const customerRole = await prisma.role.findFirstOrThrow({
        where: { name: RoleName.CUSTOMER, farmhouseId: null },
      });

      user = await prisma.user.create({
        data: {
          phone: input.phone,
          fullName: 'Guest Customer',
          isActive: true,
          userRoles: {
            create: { roleId: customerRole.id },
          },
          customerProfile: {
            create: { phoneVerifiedAt: new Date() },
          },
        },
        include: USER_ROLES_INCLUDE,
      });
    } else if (!user.isActive) {
      throw unauthorized('User account is disabled', ErrorCode.USER_DISABLED);
    }

    const { roles, permissions } = rolesAndPermissions(user);
    return this.issueSessionTokens(
      {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        roles,
        permissions,
      },
      meta,
      'AUTH_OTP_VERIFIED'
    );
  }

  private static async issueSessionTokens(
    user: {
      id: string;
      email: string | null;
      phone: string | null;
      fullName: string;
      roles: string[];
      permissions: string[];
    },
    meta: { ipAddress: string; userAgent?: string; correlationId?: string },
    auditAction: string
  ): Promise<AuthTokens> {
    const sessionId = crypto.randomUUID();
    const accessToken = signAccessToken({
      sub: user.id,
      sessionId,
      roles: user.roles,
    });
    const refreshToken = signRefreshToken({
      sub: user.id,
      sessionId,
    });

    await prisma.$transaction(async (tx) => {
      await tx.session.create({
        data: {
          id: sessionId,
          userId: user.id,
          refreshTokenHash: hashToken(refreshToken),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent ?? null,
          expiresAt: parseRefreshExpiryDate(),
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      await recordAuditLog(
        {
          actorId: user.id,
          action: auditAction,
          entityType: 'session',
          entityId: sessionId,
          ipAddress: meta.ipAddress,
          correlationId: meta.correlationId,
        },
        tx
      );
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      user,
    };
  }
}
