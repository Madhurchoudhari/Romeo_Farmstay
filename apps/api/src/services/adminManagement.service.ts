import { Prisma, RoleName } from '@prisma/client';
import type {
  AssignAdminFarmhousesInput,
  CreateAdminUserInput,
  UpdateAdminStatusInput,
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

    const farmhouseAdminRole = await prisma.role.findUnique({
      where: { name: RoleName.FARMHOUSE_ADMIN },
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
          createdAt: true,
          farmhouseAssignments: {
            where: { isActive: true },
            select: { farmhouse: { select: { id: true, name: true, slug: true } } },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return {
      data: items.map((u) => ({
        ...u,
        farmhouses: u.farmhouseAssignments.map((a) => a.farmhouse),
        farmhouseAssignments: undefined,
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

    const passwordHash = await hashPassword(input.password);

    return prisma.$transaction(async (tx) => {
      const role = await tx.role.findUniqueOrThrow({
        where: { name: RoleName.FARMHOUSE_ADMIN },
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

      return user;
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
}
