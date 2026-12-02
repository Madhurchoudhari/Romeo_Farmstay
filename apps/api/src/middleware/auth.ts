import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ErrorCode, RoleName, type PermissionKey } from '@romeo/shared';
import { prisma } from '../lib/prisma.js';
import { verifyAccessToken } from '../lib/jwt.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import type { AuthContext } from '../types/express.js';

export function getAuth(req: Request): AuthContext {
  if (!req.auth) {
    throw unauthorized();
  }
  return req.auth;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0]?.trim() ?? 'unknown';
  }
  return req.ip ?? 'unknown';
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw unauthorized('Missing or invalid Authorization header');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw unauthorized('Missing access token');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw unauthorized('Invalid or expired access token');
    }

    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      select: { id: true, userId: true, revokedAt: true, expiresAt: true },
    });

    if (!session || session.userId !== payload.sub || session.revokedAt !== null) {
      throw unauthorized('Session has been revoked', ErrorCode.SESSION_REVOKED);
    }

    if (session.expiresAt <= new Date()) {
      throw unauthorized('Session has expired', ErrorCode.SESSION_REVOKED);
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
        farmhouseAssignments: {
          where: { isActive: true },
          select: { farmhouseId: true },
        },
      },
    });

    if (!user || !user.isActive) {
      throw unauthorized('User account is disabled', ErrorCode.USER_DISABLED);
    }

    const roles = user.userRoles.map((ur) => RoleName[ur.role.name]);
    const permissionSet = new Set<string>();
    for (const ur of user.userRoles) {
      for (const rp of ur.role.rolePermissions) {
        permissionSet.add(rp.permission.key);
      }
    }

    req.auth = {
      userId: user.id,
      sessionId: session.id,
      roles,
      permissions: Array.from(permissionSet),
      assignedFarmhouseIds: user.farmhouseAssignments.map((a) => a.farmhouseId),
      ipAddress: getClientIp(req),
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Default-deny permission guard. Every protected route must explicitly specify required permissions.
 */
export function requirePermission(...required: PermissionKey[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(unauthorized());
      return;
    }

    const hasAll = required.every((perm) => req.auth?.permissions.includes(perm));
    if (!hasAll) {
      next(forbidden());
      return;
    }

    next();
  };
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}
