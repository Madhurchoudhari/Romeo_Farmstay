import { Router } from 'express';
import { z } from 'zod';
import {
  PermissionKey,
  assignAdminFarmhousesSchema,
  createAdminUserSchema,
  createCouponSchema,
  createFarmhouseSchema,
  createManualBookingSchema,
  createPaymentLinkSchema,
  initiateRefundSchema,
  listPaymentLinksQuerySchema,
  listBookingsQuerySchema,
  supportTicketsQuerySchema,
  updateSupportTicketSchema,
  listCouponsQuerySchema,
  listFarmhousesQuerySchema,
  deleteAdminUserSchema,
  updateAdminStatusSchema,
  updateAdminUserSchema,
  updateCouponSchema,
  updateFarmhouseSchema,
  uuidSchema,
  type AssignAdminFarmhousesInput,
  type CreateAdminUserInput,
  type CreateCouponInput,
  type CreateFarmhouseInput,
  type CreateManualBookingInput,
  type CreatePaymentLinkInput,
  type ListPaymentLinksQuery,
  type InitiateRefundInput,
  type ListBookingsQuery,
  type ListCouponsQuery,
  type ListFarmhousesQuery,
  type UpdateAdminStatusInput,
  type UpdateAdminUserInput,
  type DeleteAdminUserInput,
  type UpdateCouponInput,
  type UpdateFarmhouseInput,
  type SupportTicketsQuery,
  type UpdateSupportTicketInput,
} from '@romeo/shared';
import { authenticate, getAuth, requirePermission } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AdminManagementService } from '../../services/adminManagement.service.js';
import { BookingService } from '../../services/booking.service.js';
import { CouponService } from '../../services/coupon.service.js';
import {
  auditLogsQuerySchema,
  PlatformAdminService,
  superadminCustomersQuerySchema,
  transactionsQuerySchema,
  updateSettingSchema,
} from '../../services/platformAdmin.service.js';
import { FarmhouseService } from '../../services/farmhouse.service.js';
import { ManualBookingService } from '../../services/manualBooking.service.js';
import { PaymentLinkService } from '../../services/paymentLink.service.js';
import { RefundService } from '../../services/refund.service.js';
import { SupportService } from '../../services/support.service.js';

const idParamSchema = z.object({ id: uuidSchema });
const couponIdParamSchema = z.object({ id: uuidSchema });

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

superadminRouter.get(
  '/admins',
  requirePermission(PermissionKey.ADMIN_CREATE),
  validate(
    z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      search: z.string().trim().max(100).optional(),
    }),
    'query'
  ),
  async (req, res, next) => {
    try {
      const q = req.validatedQuery as { page: number; limit: number; search?: string };
      const result = await AdminManagementService.listAdminUsers(q);
      res.status(200).json(result);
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

superadminRouter.patch(
  '/admins/:id',
  requirePermission(PermissionKey.ADMIN_UPDATE),
  validate(idParamSchema, 'params'),
  validate(updateAdminUserSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await AdminManagementService.updateAdminUser(
        id,
        req.validatedBody as UpdateAdminUserInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.delete(
  '/admins/:id',
  requirePermission(PermissionKey.ADMIN_DELETE),
  validate(idParamSchema, 'params'),
  validate(deleteAdminUserSchema, 'body'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const result = await AdminManagementService.deleteAdminUser(
        id,
        req.validatedBody as DeleteAdminUserInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.get(
  '/coupons',
  requirePermission(PermissionKey.COUPON_MANAGE),
  validate(listCouponsQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await CouponService.listCoupons(req.validatedQuery as ListCouponsQuery, {
        all: true,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.post(
  '/coupons',
  requirePermission(PermissionKey.COUPON_MANAGE),
  validate(createCouponSchema),
  async (req, res, next) => {
    try {
      const body = req.validatedBody as CreateCouponInput;
      const created = await CouponService.createCoupon(
        body,
        body.farmhouseId ?? null,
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
  '/coupons/:id',
  requirePermission(PermissionKey.COUPON_MANAGE),
  validate(couponIdParamSchema, 'params'),
  validate(updateCouponSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await CouponService.updateCoupon(
        id,
        req.validatedBody as UpdateCouponInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.delete(
  '/coupons/:id',
  requirePermission(PermissionKey.COUPON_MANAGE),
  validate(couponIdParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      await CouponService.deleteCoupon(id, getAuth(req), req.correlationId);
      res.status(200).json({ data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.get(
  '/dashboard',
  requirePermission(PermissionKey.BOOKING_VIEW_ANY),
  async (_req, res, next) => {
    try {
      const dashboard = await PlatformAdminService.getDashboard();
      res.status(200).json({ data: dashboard });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.get(
  '/bookings',
  requirePermission(PermissionKey.BOOKING_VIEW_ANY),
  validate(listBookingsQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await BookingService.listAdminBookings(
        req.validatedQuery as ListBookingsQuery,
        getAuth(req)
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.get(
  '/customers',
  requirePermission(PermissionKey.BOOKING_VIEW_ANY),
  validate(superadminCustomersQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await PlatformAdminService.listCustomers(
        req.validatedQuery as z.infer<typeof superadminCustomersQuerySchema>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.get(
  '/customers/:id/bookings',
  requirePermission(PermissionKey.BOOKING_VIEW_ANY),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const result = await PlatformAdminService.listCustomerBookings(id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.get(
  '/transactions',
  requirePermission(PermissionKey.BOOKING_VIEW_ANY),
  validate(transactionsQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await PlatformAdminService.listTransactions(
        req.validatedQuery as z.infer<typeof transactionsQuerySchema>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.get(
  '/audit-logs',
  requirePermission(PermissionKey.SETTINGS_MANAGE),
  validate(auditLogsQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await PlatformAdminService.listAuditLogs(
        req.validatedQuery as z.infer<typeof auditLogsQuerySchema>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.get(
  '/settings',
  requirePermission(PermissionKey.SETTINGS_MANAGE),
  async (_req, res, next) => {
    try {
      const settings = await PlatformAdminService.listGlobalSettings();
      res.status(200).json({ data: settings });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.put(
  '/settings',
  requirePermission(PermissionKey.SETTINGS_MANAGE),
  validate(updateSettingSchema),
  async (req, res, next) => {
    try {
      const updated = await PlatformAdminService.updateGlobalSetting(
        req.validatedBody as z.infer<typeof updateSettingSchema>,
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

superadminRouter.get(
  '/support/tickets',
  requirePermission(PermissionKey.BOOKING_VIEW_ANY),
  validate(supportTicketsQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await SupportService.listTickets(
        req.validatedQuery as SupportTicketsQuery
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.patch(
  '/support/tickets/:id',
  requirePermission(PermissionKey.SETTINGS_MANAGE),
  validate(idParamSchema, 'params'),
  validate(updateSupportTicketSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await SupportService.updateTicket(
        id,
        req.validatedBody as UpdateSupportTicketInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.get(
  '/error-logs',
  requirePermission(PermissionKey.BOOKING_VIEW_ANY),
  async (req, res, next) => {
    try {
      const result = await SupportService.listErrorLogs();
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

// ---------- Payment Links ----------

superadminRouter.get(
  '/payment-links',
  requirePermission(PermissionKey.PAYMENT_LINK_MANAGE),
  validate(listPaymentLinksQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await PaymentLinkService.list(
        getAuth(req),
        req.validatedQuery as ListPaymentLinksQuery
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.post(
  '/payment-links',
  requirePermission(PermissionKey.PAYMENT_LINK_MANAGE),
  validate(createPaymentLinkSchema),
  async (req, res, next) => {
    try {
      const link = await PaymentLinkService.create(
        getAuth(req),
        req.validatedBody as CreatePaymentLinkInput
      );
      res.status(201).json({ data: link });
    } catch (err) {
      next(err);
    }
  }
);

superadminRouter.post(
  '/payment-links/:id/cancel',
  requirePermission(PermissionKey.PAYMENT_LINK_MANAGE),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const link = await PaymentLinkService.cancel(getAuth(req), id);
      res.status(200).json({ data: link });
    } catch (err) {
      next(err);
    }
  }
);

// ---------- Manual / Walk-in Booking (any farmhouse) ----------

superadminRouter.post(
  '/bookings/manual',
  requirePermission(PermissionKey.BOOKING_CREATE_MANUAL),
  validate(createManualBookingSchema),
  async (req, res, next) => {
    try {
      const booking = await ManualBookingService.create(
        getAuth(req),
        req.validatedBody as CreateManualBookingInput
      );
      res.status(201).json({ data: booking });
    } catch (err) {
      next(err);
    }
  }
);
