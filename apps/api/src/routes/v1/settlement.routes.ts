import { Router } from 'express';
import {
  PermissionKey,
  RoleName,
  setFarmhouseCommissionSchema,
  settlementQuerySchema,
  settleBookingSchema,
  uuidSchema,
  type SetFarmhouseCommissionInput,
  type SettleBookingInput,
  type SettlementQuery,
} from '@romeo/shared';
import { z } from 'zod';
import { authenticate, getAuth, requirePermission } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { SettlementService } from '../../services/settlement.service.js';

const bookingParamSchema = z.object({ bookingId: uuidSchema });
const farmhouseCommissionParamSchema = z.object({ farmhouseId: uuidSchema });

// ---------------------------------------------------------------------------
// Superadmin: full view + settle / unsettle actions
// ---------------------------------------------------------------------------

export const superadminSettlementRouter = Router();
superadminSettlementRouter.use(authenticate);

superadminSettlementRouter.get(
  '/',
  requirePermission(PermissionKey.SETTLEMENT_MANAGE),
  validate(settlementQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const data = await SettlementService.list(getAuth(req), req.validatedQuery as SettlementQuery, {
        isSuperAdmin: true,
      });
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  }
);

superadminSettlementRouter.put(
  '/farmhouses/:farmhouseId/commission',
  requirePermission(PermissionKey.SETTLEMENT_MANAGE),
  validate(farmhouseCommissionParamSchema, 'params'),
  validate(setFarmhouseCommissionSchema),
  async (req, res, next) => {
    try {
      const { farmhouseId } = req.validatedParams as { farmhouseId: string };
      const { percent } = req.validatedBody as SetFarmhouseCommissionInput;
      const result = await SettlementService.setFarmhouseCommission(
        getAuth(req),
        farmhouseId,
        percent
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

superadminSettlementRouter.post(
  '/:bookingId/settle',
  requirePermission(PermissionKey.SETTLEMENT_MANAGE),
  validate(bookingParamSchema, 'params'),
  validate(settleBookingSchema),
  async (req, res, next) => {
    try {
      const { bookingId } = req.validatedParams as { bookingId: string };
      const settlement = await SettlementService.settle(
        getAuth(req),
        bookingId,
        req.validatedBody as SettleBookingInput
      );
      res.status(201).json({ data: settlement });
    } catch (err) {
      next(err);
    }
  }
);

superadminSettlementRouter.delete(
  '/:bookingId/settle',
  requirePermission(PermissionKey.SETTLEMENT_MANAGE),
  validate(bookingParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { bookingId } = req.validatedParams as { bookingId: string };
      const result = await SettlementService.unsettle(getAuth(req), bookingId);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

// ---------------------------------------------------------------------------
// Farmhouse admin / staff: read-only view scoped to assigned farmhouses
// ---------------------------------------------------------------------------

export const adminSettlementRouter = Router();
adminSettlementRouter.use(authenticate);

adminSettlementRouter.get(
  '/',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_FARMHOUSE),
  validate(settlementQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const isSuperAdmin = auth.roles.includes(RoleName.SUPER_ADMIN);
      const data = await SettlementService.list(auth, req.validatedQuery as SettlementQuery, {
        isSuperAdmin,
      });
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  }
);
