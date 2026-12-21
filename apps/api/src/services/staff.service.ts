import {
  PermissionKey,
  RoleName,
  type CreateStaffMemberInput,
  type CreateStaffRoleInput,
  type UpdateStaffMemberInput,
  type UpdateStaffRoleInput,
} from '@romeo/shared';
import { prisma } from '../lib/prisma.js';
import { hashPassword } from '../lib/password.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { TenantScopeService } from './tenantAccess.service.js';
import type { AuthContext } from '../types/express.js';

/**
 * Permissions that may be granted to farmhouse-scoped custom staff roles.
 * Platform-level permissions (any-farmhouse, admin management, settings,
 * staff management itself) are intentionally excluded.
 */
const NON_GRANTABLE_PERMISSIONS = new Set<string>([
  PermissionKey.FARMHOUSE_CREATE,
  PermissionKey.FARMHOUSE_UPDATE_ANY,
  PermissionKey.FARMHOUSE_DEACTIVATE,
  PermissionKey.FARMHOUSE_VIEW_ANY,
  PermissionKey.ADMIN_CREATE,
  PermissionKey.ADMIN_ASSIGN,
  PermissionKey.ADMIN_UPDATE_STATUS,
  PermissionKey.ADMIN_UPDATE,
  PermissionKey.ADMIN_DELETE,
  PermissionKey.BOOKING_VIEW_ANY,
  PermissionKey.REFUND_INITIATE_ANY,
  PermissionKey.SETTINGS_MANAGE,
  PermissionKey.STAFF_MANAGE,
  PermissionKey.SETTLEMENT_MANAGE,
]);

export const GRANTABLE_STAFF_PERMISSIONS = Object.values(PermissionKey).filter(
  (p) => !NON_GRANTABLE_PERMISSIONS.has(p)
);

const RESERVED_ROLE_NAMES = new Set<string>([
  RoleName.SUPER_ADMIN,
  RoleName.FARMHOUSE_ADMIN,
  RoleName.CUSTOMER,
]);

function assertValidRoleName(name: string): void {
  if (RESERVED_ROLE_NAMES.has(name)) {
    throw badRequest(`Role name "${name}" is reserved`);
  }
}

function assertGrantablePermissions(permissions: string[]): void {
  const grantable = new Set<string>(GRANTABLE_STAFF_PERMISSIONS);
  const invalid = permissions.filter((p) => !grantable.has(p));
  if (invalid.length > 0) {
    throw badRequest(`Permissions cannot be granted to farmhouse staff: ${invalid.join(', ')}`);
  }
}

export class StaffService {
  static async listRoles(auth: AuthContext, farmhouseId: string) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const roles = await prisma.role.findMany({
      where: { farmhouseId },
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { userRoles: true } },
      },
      orderBy: { name: 'asc' },
    });

    return roles.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      permissions: r.rolePermissions.map((rp) => rp.permission.key),
      memberCount: r._count.userRoles,
      createdAt: r.createdAt,
    }));
  }

  static async createRole(auth: AuthContext, farmhouseId: string, input: CreateStaffRoleInput) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);
    assertValidRoleName(input.name);
    assertGrantablePermissions(input.permissions);

    const existing = await prisma.role.findFirst({
      where: { farmhouseId, name: input.name },
    });
    if (existing) {
      throw conflict(`Role "${input.name}" already exists for this farmhouse`);
    }

    const role = await prisma.role.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        farmhouseId,
        rolePermissions: {
          create: input.permissions.map((key) => ({
            permission: { connect: { key } },
          })),
        },
      },
      include: { rolePermissions: { include: { permission: true } } },
    });

    return {
      id: role.id,
      name: role.name,
      description: role.description,
      permissions: role.rolePermissions.map((rp) => rp.permission.key),
      memberCount: 0,
      createdAt: role.createdAt,
    };
  }

  static async updateRole(
    auth: AuthContext,
    farmhouseId: string,
    roleId: string,
    input: UpdateStaffRoleInput
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const role = await prisma.role.findFirst({
      where: { id: roleId, farmhouseId },
    });
    if (!role) {
      throw notFound('Role not found');
    }

    if (input.name) assertValidRoleName(input.name);
    if (input.permissions) assertGrantablePermissions(input.permissions);

    if (input.name && input.name !== role.name) {
      const clash = await prisma.role.findFirst({
        where: { farmhouseId, name: input.name, id: { not: roleId } },
      });
      if (clash) {
        throw conflict(`Role "${input.name}" already exists for this farmhouse`);
      }
    }

    const permissionIds = input.permissions
      ? await prisma.permission.findMany({
          where: { key: { in: input.permissions } },
          select: { id: true },
        })
      : [];

    const updated = await prisma.$transaction(async (tx) => {
      if (input.permissions) {
        await tx.rolePermission.deleteMany({ where: { roleId } });
        await tx.rolePermission.createMany({
          data: permissionIds.map((p) => ({ roleId, permissionId: p.id })),
        });
      }
      return tx.role.update({
        where: { id: roleId },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
        },
        include: {
          rolePermissions: { include: { permission: true } },
          _count: { select: { userRoles: true } },
        },
      });
    });

    return {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      permissions: updated.rolePermissions.map((rp) => rp.permission.key),
      memberCount: updated._count.userRoles,
      createdAt: updated.createdAt,
    };
  }

  static async deleteRole(auth: AuthContext, farmhouseId: string, roleId: string) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const role = await prisma.role.findFirst({
      where: { id: roleId, farmhouseId },
      include: { _count: { select: { userRoles: true } } },
    });
    if (!role) {
      throw notFound('Role not found');
    }
    if (role._count.userRoles > 0) {
      throw conflict('Cannot delete a role that is assigned to team members');
    }

    await prisma.role.delete({ where: { id: roleId } });
    return { deleted: true };
  }

  static async listStaff(auth: AuthContext, farmhouseId: string) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const users = await prisma.user.findMany({
      where: {
        isActive: true,
        farmhouseAssignments: { some: { farmhouseId, isActive: true } },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        userRoles: { include: { role: { select: { id: true, name: true, farmhouseId: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      isActive: u.isActive,
      createdAt: u.createdAt,
      roles: u.userRoles.map((ur) => ({
        id: ur.role.id,
        name: ur.role.name,
        isCustom: ur.role.farmhouseId === farmhouseId,
      })),
    }));
  }

  static async createStaff(
    auth: AuthContext,
    farmhouseId: string,
    input: CreateStaffMemberInput
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const role = await prisma.role.findFirst({
      where: { id: input.roleId, farmhouseId },
    });
    if (!role) {
      throw badRequest('Selected role does not belong to this farmhouse');
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: input.email }, ...(input.phone ? [{ phone: input.phone }] : [])] },
    });
    if (existing) {
      throw conflict('A user with this email or phone already exists');
    }

    const passwordHash = await hashPassword(input.password);

    const user = await prisma.user.create({
      data: {
        email: input.email,
        phone: input.phone ?? null,
        passwordHash,
        fullName: input.fullName,
        isActive: true,
        userRoles: { create: { roleId: role.id } },
        farmhouseAssignments: {
          create: { farmhouseId, assignedBy: auth.userId },
        },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        userRoles: { include: { role: { select: { id: true, name: true, farmhouseId: true } } } },
      },
    });

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      isActive: user.isActive,
      createdAt: user.createdAt,
      roles: user.userRoles.map((ur) => ({
        id: ur.role.id,
        name: ur.role.name,
        isCustom: ur.role.farmhouseId === farmhouseId,
      })),
    };
  }

  static async updateStaff(
    auth: AuthContext,
    farmhouseId: string,
    userId: string,
    input: UpdateStaffMemberInput
  ) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const assignment = await prisma.adminFarmhouseAssignment.findFirst({
      where: { userId, farmhouseId },
    });
    if (!assignment) {
      throw notFound('Team member not found for this farmhouse');
    }

    if (input.email) {
      const clash = await prisma.user.findFirst({
        where: { email: input.email, id: { not: userId } },
      });
      if (clash) throw conflict('This email is already in use');
    }

    let newRoleId: string | null = null;
    if (input.roleId) {
      const role = await prisma.role.findFirst({
        where: { id: input.roleId, farmhouseId },
      });
      if (!role) throw badRequest('Selected role does not belong to this farmhouse');
      newRoleId = role.id;
    }

    const farmhouseRoleIds = (
      await prisma.role.findMany({ where: { farmhouseId }, select: { id: true } })
    ).map((r) => r.id);

    const user = await prisma.$transaction(async (tx) => {
      if (newRoleId) {
        await tx.userRole.deleteMany({
          where: { userId, roleId: { in: farmhouseRoleIds } },
        });
        await tx.userRole.create({ data: { userId, roleId: newRoleId } });
      }

      return tx.user.update({
        where: { id: userId },
        data: {
          ...(input.fullName ? { fullName: input.fullName } : {}),
          ...(input.email ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.password
            ? { passwordHash: await hashPassword(input.password) }
            : {}),
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isActive: true,
          createdAt: true,
          userRoles: {
            include: { role: { select: { id: true, name: true, farmhouseId: true } } },
          },
        },
      });
    });

    if (input.isActive === false) {
      await prisma.adminFarmhouseAssignment.updateMany({
        where: { userId, farmhouseId },
        data: { isActive: false },
      });
    } else if (input.isActive === true && !assignment.isActive) {
      await prisma.adminFarmhouseAssignment.updateMany({
        where: { userId, farmhouseId },
        data: { isActive: true },
      });
    }

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      isActive: user.isActive,
      createdAt: user.createdAt,
      roles: user.userRoles.map((ur) => ({
        id: ur.role.id,
        name: ur.role.name,
        isCustom: ur.role.farmhouseId === farmhouseId,
      })),
    };
  }

  static async removeStaff(auth: AuthContext, farmhouseId: string, userId: string) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const assignment = await prisma.adminFarmhouseAssignment.findFirst({
      where: { userId, farmhouseId },
    });
    if (!assignment) {
      throw notFound('Team member not found for this farmhouse');
    }

    const farmhouseRoleIds = (
      await prisma.role.findMany({ where: { farmhouseId }, select: { id: true } })
    ).map((r) => r.id);

    await prisma.$transaction(async (tx) => {
      await tx.adminFarmhouseAssignment.delete({
        where: { userId_farmhouseId: { userId, farmhouseId } },
      });
      await tx.userRole.deleteMany({
        where: { userId, roleId: { in: farmhouseRoleIds } },
      });
    });

    const remainingRoles = await prisma.userRole.count({ where: { userId } });
    const remainingAssignments = await prisma.adminFarmhouseAssignment.count({
      where: { userId, isActive: true },
    });
    if (remainingRoles === 0 && remainingAssignments === 0) {
      await prisma.user.update({ where: { id: userId }, data: { isActive: false } });
    }

    return { removed: true };
  }
}
