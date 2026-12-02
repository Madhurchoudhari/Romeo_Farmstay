import { Router } from 'express';
import { z } from 'zod';
import {
  PermissionKey,
  assignAdminFarmhousesSchema,
  createAdminUserSchema,
  createFarmhouseSchema,
  initiateRefundSchema,
  listFarmhousesQuerySchema,
  updateAdminStatusSchema,
  updateFarmhouseSchema,
  uuidSchema,
  type AssignAdminFarmhousesInput,
  type CreateAdminUserInput,
  type CreateFarmhouseInput,
  type InitiateRefundInput,
  type ListFarmhousesQuery,
  type UpdateAdminStatusInput,
  type UpdateFarmhouseInput,
} from '@romeo/shared';
import { authenticate, getAuth, requirePermission } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AdminManagementService } from '../../services/adminManagement.service.js';
import { FarmhouseService } from '../../services/farmhouse.service.js';
import { RefundService } from '../../services/refund.service.js';

const idParamSchema = z.object({ id: uuidSchema });

export const superadminRouter = Router();

superadminRouter.use(authenticate);

superadminRouter.get(
  '/farmhouses',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_ANY),
  validate(listFarmhousesQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await FarmhouseService.listAllFarmhouses(
        req.validatedQuery as ListFarmhousesQuery
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.post(
  '/farmhouses',
  requirePermission(PermissionKey.FARMHOUSE_CREATE),
  validate(createFarmhouseSchema),
  async (req, res, next) => {
    try {
      const created = await FarmhouseService.createFarmhouse(
        req.validatedBody as CreateFarmhouseInput,
        getAuth(req),
        req.correlationId
      );
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.patch(
  '/farmhouses/:id',
  requirePermission(PermissionKey.FARMHOUSE_UPDATE_ANY),
  validate(idParamSchema, 'params'),
  validate(updateFarmhouseSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await FarmhouseService.updateFarmhouse(
        id,
        req.validatedBody as UpdateFarmhouseInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.post(
  '/farmhouses/:id/deactivate',
  requirePermission(PermissionKey.FARMHOUSE_DEACTIVATE),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await FarmhouseService.deactivateFarmhouse(
        id,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.post(
  '/admins',
  requirePermission(PermissionKey.ADMIN_CREATE),
  validate(createAdminUserSchema),
  async (req, res, next) => {
    try {
      const admin = await AdminManagementService.createAdminUser(
        req.validatedBody as CreateAdminUserInput,
        getAuth(req),
        req.correlationId
      );
      res.status(201).json({ data: admin });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.post(
  '/admins/:id/farmhouses',
  requirePermission(PermissionKey.ADMIN_ASSIGN),
  validate(idParamSchema, 'params'),
  validate(assignAdminFarmhousesSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const assignments = await AdminManagementService.assignFarmhouses(
        id,
        req.validatedBody as AssignAdminFarmhousesInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: assignments });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.patch(
  '/admins/:id/status',
  requirePermission(PermissionKey.ADMIN_UPDATE_STATUS),
  validate(idParamSchema, 'params'),
  validate(updateAdminStatusSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await AdminManagementService.updateAdminStatus(
        id,
        req.validatedBody as UpdateAdminStatusInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.post(
  '/bookings/:id/refund',
  requirePermission(PermissionKey.REFUND_INITIATE_ANY),
  validate(idParamSchema, 'params'),
  validate(initiateRefundSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const refund = await RefundService.initiateRefundBySuperAdmin(
        id,
        req.validatedBody as InitiateRefundInput,
        getAuth(req),
        req.correlationId
      );
      res.status(201).json({ data: refund });
    } catch (err) {
      next(err);
    }
  }
);
