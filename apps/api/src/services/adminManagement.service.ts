import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { RoleName } from '@romeo/shared';
import type {
  AssignAdminFarmhousesInput,
  CreateAdminUserInput,
  DeleteAdminUserInput,
  UpdateAdminStatusInput,
  UpdateAdminUserInput,
} from '@romeo/shared';
import { conflict, notFound } from '../lib/errors.js';
import { hashPassword } from '../lib/password.js';
import { prisma } from '../lib/prisma.js';
import type { AuthContext } from '../types/express.js';
import { recordAuditLog } from './audit.service.js';

export class AdminManagementService {
  static async listAdminUsers(query: { page: number; limit: number; search?: string }) {
    const { page, limit } = query;
    const skip = (page - 1) * limit;

    const farmhouseAdminRole = await prisma.role.findFirst({
      where: { name: RoleName.FARMHOUSE_ADMIN, farmhouseId: null },
    });
    if (!farmhouseAdminRole) {
      return { data: [], meta: { page, limit, total: 0, totalPages: 1 } };
    }

    const where: Prisma.UserWhereInput = {
      userRoles: { some: { roleId: farmhouseAdminRole.id } },
      ...(query.search
        ? {
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          farmhouseAssignments: {
            select: {
              id: true,
              farmhouseId: true,
              isActive: true,
              createdAt: true,
              farmhouse: { select: { id: true, name: true, slug: true } },
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return {
      data: items.map((u) => ({
        ...u,
        farmhouses: u.farmhouseAssignments
          .filter((a) => a.isActive)
          .map((a) => a.farmhouse),
        assignments: u.farmhouseAssignments,
      })),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  static async createAdminUser(
    input: CreateAdminUserInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw conflict('An account with this email already exists');
    }

    const generatedPassword = input.password
      ? null
      : `Aa1!${randomBytes(6).toString('base64url')}`;
    const plainPassword = input.password ?? generatedPassword!;
    const passwordHash = await hashPassword(plainPassword);

    return prisma.$transaction(async (tx) => {
      const role = await tx.role.findFirstOrThrow({
        where: { name: RoleName.FARMHOUSE_ADMIN, farmhouseId: null },
      });

      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          fullName: input.fullName,
          phone: input.phone ?? null,
          isActive: true,
          userRoles: {
            create: { roleId: role.id },
          },
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          isActive: true,
          createdAt: true,
        },
      });

      if (input.farmhouseIds && input.farmhouseIds.length > 0) {
        const farmhouses = await tx.farmhouse.findMany({
          where: { id: { in: input.farmhouseIds } },
          select: { id: true },
        });
        if (farmhouses.length !== input.farmhouseIds.length) {
          throw notFound('One or more farmhouses were not found');
        }

        await tx.adminFarmhouseAssignment.createMany({
          data: input.farmhouseIds.map((farmhouseId) => ({
            userId: user.id,
            farmhouseId,
            assignedBy: auth.userId,
            isActive: true,
          })),
        });
      }

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'ADMIN_USER_CREATED',
          entityType: 'user',
          entityId: user.id,
          afterState: { ...user, farmhouseIds: input.farmhouseIds ?? [] },
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return { ...user, temporaryPassword: generatedPassword };
    });
  }

  static async assignFarmhouses(
    adminUserId: string,
    input: AssignAdminFarmhousesInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      const adminUser = await tx.user.findUnique({
        where: { id: adminUserId },
        include: { farmhouseAssignments: true },
      });
      if (!adminUser) {
        throw notFound('Admin user not found');
      }

      const farmhouses = await tx.farmhouse.findMany({
        where: { id: { in: input.farmhouseIds } },
        select: { id: true },
      });
      if (farmhouses.length !== input.farmhouseIds.length) {
        throw notFound('One or more farmhouses were not found');
      }

      if (input.replaceExisting) {
        await tx.adminFarmhouseAssignment.updateMany({
          where: { userId: adminUserId },
          data: { isActive: false },
        });
      }

      for (const farmhouseId of input.farmhouseIds) {
        await tx.adminFarmhouseAssignment.upsert({
          where: {
            userId_farmhouseId: { userId: adminUserId, farmhouseId },
          },
          update: {
            isActive: true,
            assignedBy: auth.userId,
          },
          create: {
            userId: adminUserId,
            farmhouseId,
            assignedBy: auth.userId,
            isActive: true,
          },
        });
      }

      const updatedAssignments = await tx.adminFarmhouseAssignment.findMany({
        where: { userId: adminUserId, isActive: true },
        select: { farmhouseId: true, isActive: true },
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'ADMIN_FARMHOUSES_ASSIGNED',
          entityType: 'admin_farmhouse_assignment',
          entityId: adminUserId,
          beforeState: adminUser.farmhouseAssignments,
          afterState: updatedAssignments,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return updatedAssignments;
    });
  }

  static async updateAdminStatus(
    adminUserId: string,
    input: UpdateAdminStatusInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: adminUserId },
        select: { id: true, isActive: true, email: true },
      });
      if (!existing) {
        throw notFound('Admin user not found');
      }

      const updated = await tx.user.update({
        where: { id: adminUserId },
        data: { isActive: input.isActive },
        select: { id: true, isActive: true, email: true },
      });

      // Immediately revoke all active sessions when an admin is disabled
      if (!input.isActive) {
        await tx.session.updateMany({
          where: { userId: adminUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: input.isActive ? 'ADMIN_USER_ACTIVATED' : 'ADMIN_USER_DEACTIVATED',
          entityType: 'user',
          entityId: adminUserId,
          beforeState: existing,
          afterState: { ...updated, reason: input.reason },
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return updated;
    });
  }

  static async updateAdminUser(
    adminUserId: string,
    input: UpdateAdminUserInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: adminUserId },
        select: { id: true, email: true, fullName: true, phone: true, isActive: true },
      });
      if (!existing) {
        throw notFound('Admin user not found');
      }

      if (input.email && input.email !== existing.email) {
        const emailTaken = await tx.user.findUnique({ where: { email: input.email } });
        if (emailTaken) {
          throw conflict('An account with this email already exists');
        }
      }
      if (input.phone && input.phone !== existing.phone) {
        const phoneTaken = await tx.user.findUnique({ where: { phone: input.phone } });
        if (phoneTaken) {
          throw conflict('An account with this phone number already exists');
        }
      }

      const data: Prisma.UserUpdateInput = {};
      if (input.fullName !== undefined) data.fullName = input.fullName;
      if (input.email !== undefined) data.email = input.email;
      if (input.phone !== undefined) data.phone = input.phone;
      if (input.password) {
        data.passwordHash = await hashPassword(input.password);
        // Password change revokes existing sessions so the new password is required
        await tx.session.updateMany({
          where: { userId: adminUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      const updated = await tx.user.update({
        where: { id: adminUserId },
        data,
        select: { id: true, email: true, fullName: true, phone: true, isActive: true, lastLoginAt: true },
      });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'ADMIN_USER_UPDATED',
          entityType: 'user',
          entityId: adminUserId,
          beforeState: existing,
          afterState: { ...updated, passwordChanged: Boolean(input.password) },
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return updated;
    });
  }

  static async deleteAdminUser(
    adminUserId: string,
    input: DeleteAdminUserInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    if (adminUserId === auth.userId) {
      throw conflict('You cannot delete your own account');
    }

    return prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: adminUserId },
        include: {
          userRoles: { include: { role: { select: { name: true } } } },
          _count: { select: { bookings: true } },
        },
      });
      if (!existing) {
        throw notFound('Admin user not found');
      }

      const isFarmhouseAdmin = existing.userRoles.some(
        (r) => r.role.name === RoleName.FARMHOUSE_ADMIN
      );
      if (!isFarmhouseAdmin) {
        throw conflict('Only farmhouse admin accounts can be deleted here');
      }
      if (existing._count.bookings > 0) {
        throw conflict('This account has booking history and cannot be deleted');
      }

      const before = {
        id: existing.id,
        email: existing.email,
        fullName: existing.fullName,
      };

      await tx.user.delete({ where: { id: adminUserId } });

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'ADMIN_USER_DELETED',
          entityType: 'user',
          entityId: adminUserId,
          beforeState: before,
          afterState: { reason: input.reason ?? null },
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return { id: adminUserId };
    });
  }
}
