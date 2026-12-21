import { Router } from 'express';
import { z } from 'zod';
import {
  PermissionKey,
  createStaffMemberSchema,
  createStaffRoleSchema,
  updateStaffMemberSchema,
  updateStaffRoleSchema,
  uuidSchema,
  type CreateStaffMemberInput,
  type CreateStaffRoleInput,
  type UpdateStaffMemberInput,
  type UpdateStaffRoleInput,
} from '@romeo/shared';
import { getAuth, requirePermission } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { StaffService } from '../../services/staff.service.js';

export const staffRouter = Router();

const farmhouseParamsSchema = z.object({ farmhouseId: uuidSchema });
const roleParamsSchema = z.object({ farmhouseId: uuidSchema, roleId: uuidSchema });
const memberParamsSchema = z.object({ farmhouseId: uuidSchema, userId: uuidSchema });

const staffGuard = requirePermission(PermissionKey.STAFF_MANAGE);

staffRouter.get(
  '/farmhouses/:farmhouseId/roles',
  staffGuard,
  validate(farmhouseParamsSchema, 'params'),
  async (req, res, next) => {
    try {
      const { farmhouseId } = req.validatedParams as { farmhouseId: string };
      const roles = await StaffService.listRoles(getAuth(req), farmhouseId);
      res.status(200).json({ data: roles });
    } catch (err) {
      next(err);
    }
  }
);

staffRouter.post(
  '/farmhouses/:farmhouseId/roles',
  staffGuard,
  validate(farmhouseParamsSchema, 'params'),
  validate(createStaffRoleSchema),
  async (req, res, next) => {
    try {
      const { farmhouseId } = req.validatedParams as { farmhouseId: string };
      const role = await StaffService.createRole(
        getAuth(req),
        farmhouseId,
        req.validatedBody as CreateStaffRoleInput
      );
      res.status(201).json({ data: role });
    } catch (err) {
      next(err);
    }
  }
);

staffRouter.put(
  '/farmhouses/:farmhouseId/roles/:roleId',
  staffGuard,
  validate(roleParamsSchema, 'params'),
  validate(updateStaffRoleSchema),
  async (req, res, next) => {
    try {
      const { farmhouseId, roleId } = req.validatedParams as {
        farmhouseId: string;
        roleId: string;
      };
      const role = await StaffService.updateRole(
        getAuth(req),
        farmhouseId,
        roleId,
        req.validatedBody as UpdateStaffRoleInput
      );
      res.status(200).json({ data: role });
    } catch (err) {
      next(err);
    }
  }
);

staffRouter.delete(
  '/farmhouses/:farmhouseId/roles/:roleId',
  staffGuard,
  validate(roleParamsSchema, 'params'),
  async (req, res, next) => {
    try {
      const { farmhouseId, roleId } = req.validatedParams as {
        farmhouseId: string;
        roleId: string;
      };
      const result = await StaffService.deleteRole(getAuth(req), farmhouseId, roleId);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

staffRouter.get(
  '/farmhouses/:farmhouseId/staff',
  staffGuard,
  validate(farmhouseParamsSchema, 'params'),
  async (req, res, next) => {
    try {
      const { farmhouseId } = req.validatedParams as { farmhouseId: string };
      const staff = await StaffService.listStaff(getAuth(req), farmhouseId);
      res.status(200).json({ data: staff });
    } catch (err) {
      next(err);
    }
  }
);

staffRouter.post(
  '/farmhouses/:farmhouseId/staff',
  staffGuard,
  validate(farmhouseParamsSchema, 'params'),
  validate(createStaffMemberSchema),
  async (req, res, next) => {
    try {
      const { farmhouseId } = req.validatedParams as { farmhouseId: string };
      const member = await StaffService.createStaff(
        getAuth(req),
        farmhouseId,
        req.validatedBody as CreateStaffMemberInput
      );
      res.status(201).json({ data: member });
    } catch (err) {
      next(err);
    }
  }
);

staffRouter.put(
  '/farmhouses/:farmhouseId/staff/:userId',
  staffGuard,
  validate(memberParamsSchema, 'params'),
  validate(updateStaffMemberSchema),
  async (req, res, next) => {
    try {
      const { farmhouseId, userId } = req.validatedParams as {
        farmhouseId: string;
        userId: string;
      };
      const member = await StaffService.updateStaff(
        getAuth(req),
        farmhouseId,
        userId,
        req.validatedBody as UpdateStaffMemberInput
      );
      res.status(200).json({ data: member });
    } catch (err) {
      next(err);
    }
  }
);

staffRouter.delete(
  '/farmhouses/:farmhouseId/staff/:userId',
  staffGuard,
  validate(memberParamsSchema, 'params'),
  async (req, res, next) => {
    try {
      const { farmhouseId, userId } = req.validatedParams as {
        farmhouseId: string;
        userId: string;
      };
      const result = await StaffService.removeStaff(getAuth(req), farmhouseId, userId);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);
