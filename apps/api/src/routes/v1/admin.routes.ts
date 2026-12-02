import { Router } from 'express';
import { z } from 'zod';
import {
  PermissionKey,
  adminApproveBookingSchema,
  adminCancelBookingSchema,
  adminRejectBookingSchema,
  calendarRangeQuerySchema,
  createDateBlockSchema,
  createPriceRuleSchema,
  initiateRefundSchema,
  listBookingsQuerySchema,
  offlinePaymentSchema,
  registerDeviceTokenSchema,
  unregisterDeviceTokenSchema,
  updateFarmhouseBookingSettingsSchema,
  updateOwnFarmhouseSchema,
  updatePriceRuleSchema,
  uuidSchema,
  type AdminApproveBookingInput,
  type AdminCancelBookingInput,
  type AdminRejectBookingInput,
  type CalendarRangeQuery,
  type CreateDateBlockInput,
  type CreatePriceRuleInput,
  type InitiateRefundInput,
  type ListBookingsQuery,
  type OfflinePaymentInput,
  type RegisterDeviceTokenInput,
  type UnregisterDeviceTokenInput,
  type UpdateFarmhouseBookingSettingsInput,
  type UpdateOwnFarmhouseInput,
  type UpdatePriceRuleInput,
} from '@romeo/shared';
import { authenticate, getAuth, requirePermission } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AdminDashboardService } from '../../services/adminDashboard.service.js';
import { BookingService } from '../../services/booking.service.js';
import { BookingLifecycleService } from '../../services/bookingLifecycle.service.js';
import { CalendarAdminService } from '../../services/calendarAdmin.service.js';
import { DeviceTokenService } from '../../services/deviceToken.service.js';
import { FarmhouseService } from '../../services/farmhouse.service.js';
import { RefundService } from '../../services/refund.service.js';

const idParamSchema = z.object({ id: uuidSchema });
const ruleParamSchema = z.object({ id: uuidSchema, ruleId: uuidSchema });
const blockParamSchema = z.object({ id: uuidSchema, blockId: uuidSchema });

export const adminRouter = Router();

adminRouter.use(authenticate);

adminRouter.get(
  '/farmhouses',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  async (req, res, next) => {
    try {
      const farmhouses = await FarmhouseService.getMyFarmhouses(getAuth(req));
      res.status(200).json({ data: farmhouses });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/farmhouses/:id',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const farmhouse = await FarmhouseService.getMyFarmhouseById(id, getAuth(req));
      res.status(200).json({ data: farmhouse });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/farmhouses/:id',
  requirePermission(PermissionKey.FARMHOUSE_UPDATE_OWN),
  validate(idParamSchema, 'params'),
  validate(updateOwnFarmhouseSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await FarmhouseService.updateMyFarmhouse(
        id,
        req.validatedBody as UpdateOwnFarmhouseInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/farmhouses/:id/media',
  requirePermission(PermissionKey.MEDIA_VIEW_PRIVATE_OWN_FARMHOUSE),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const media = await FarmhouseService.getMyFarmhouseMedia(id, getAuth(req));
      res.status(200).json({ data: media });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/bookings',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_FARMHOUSE),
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

adminRouter.get(
  '/bookings/:id',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_FARMHOUSE),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const booking = await BookingService.getAdminBookingById(id, getAuth(req));
      res.status(200).json({ data: booking });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/farmhouses/:id/calendar',
  requirePermission(PermissionKey.CALENDAR_MANAGE_OWN),
  validate(idParamSchema, 'params'),
  validate(calendarRangeQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const calendar = await CalendarAdminService.getCalendar(
        id,
        req.validatedQuery as CalendarRangeQuery,
        getAuth(req)
      );
      res.status(200).json({ data: calendar });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/farmhouses/:id/price-rules',
  requirePermission(PermissionKey.PRICING_MANAGE_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const rules = await CalendarAdminService.listPriceRules(id, getAuth(req));
      res.status(200).json({ data: rules });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/farmhouses/:id/price-rules',
  requirePermission(PermissionKey.PRICING_MANAGE_OWN),
  validate(idParamSchema, 'params'),
  validate(createPriceRuleSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const created = await CalendarAdminService.createPriceRule(
        id,
        req.validatedBody as CreatePriceRuleInput,
        getAuth(req),
        req.correlationId
      );
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/farmhouses/:id/price-rules/:ruleId',
  requirePermission(PermissionKey.PRICING_MANAGE_OWN),
  validate(ruleParamSchema, 'params'),
  validate(updatePriceRuleSchema),
  async (req, res, next) => {
    try {
      const { id, ruleId } = req.validatedParams as { id: string; ruleId: string };
      const updated = await CalendarAdminService.updatePriceRule(
        id,
        ruleId,
        req.validatedBody as UpdatePriceRuleInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  '/farmhouses/:id/price-rules/:ruleId',
  requirePermission(PermissionKey.PRICING_MANAGE_OWN),
  validate(ruleParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id, ruleId } = req.validatedParams as { id: string; ruleId: string };
      await CalendarAdminService.deletePriceRule(id, ruleId, getAuth(req), req.correlationId);
      res.status(200).json({ data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/farmhouses/:id/date-blocks',
  requirePermission(PermissionKey.CALENDAR_MANAGE_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const blocks = await CalendarAdminService.listDateBlocks(id, getAuth(req));
      res.status(200).json({ data: blocks });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/farmhouses/:id/date-blocks',
  requirePermission(PermissionKey.CALENDAR_MANAGE_OWN),
  validate(idParamSchema, 'params'),
  validate(createDateBlockSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const created = await CalendarAdminService.createDateBlock(
        id,
        req.validatedBody as CreateDateBlockInput,
        getAuth(req),
        req.correlationId
      );
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  '/farmhouses/:id/date-blocks/:blockId',
  requirePermission(PermissionKey.CALENDAR_MANAGE_OWN),
  validate(blockParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id, blockId } = req.validatedParams as { id: string; blockId: string };
      await CalendarAdminService.deleteDateBlock(id, blockId, getAuth(req), req.correlationId);
      res.status(200).json({ data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/farmhouses/:id/booking-settings',
  requirePermission(PermissionKey.BOOKING_SETTINGS_MANAGE_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const settings = await CalendarAdminService.getBookingSettings(id, getAuth(req));
      res.status(200).json({ data: settings });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/farmhouses/:id/booking-settings',
  requirePermission(PermissionKey.BOOKING_SETTINGS_MANAGE_OWN),
  validate(idParamSchema, 'params'),
  validate(updateFarmhouseBookingSettingsSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await CalendarAdminService.updateBookingSettings(
        id,
        req.validatedBody as UpdateFarmhouseBookingSettingsInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:id/approve',
  requirePermission(PermissionKey.BOOKING_APPROVE_REJECT_OWN),
  validate(idParamSchema, 'params'),
  validate(adminApproveBookingSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const result = await BookingLifecycleService.approveRequest(
        id,
        req.validatedBody as AdminApproveBookingInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:id/reject',
  requirePermission(PermissionKey.BOOKING_APPROVE_REJECT_OWN),
  validate(idParamSchema, 'params'),
  validate(adminRejectBookingSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const result = await BookingLifecycleService.rejectRequest(
        id,
        req.validatedBody as AdminRejectBookingInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:id/cancel',
  requirePermission(PermissionKey.BOOKING_CANCEL_OWN_FARMHOUSE),
  validate(idParamSchema, 'params'),
  validate(adminCancelBookingSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const result = await BookingLifecycleService.cancelByAdmin(
        id,
        req.validatedBody as AdminCancelBookingInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:id/check-in',
  requirePermission(PermissionKey.BOOKING_CHECKIN_OUT_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await BookingLifecycleService.checkInBooking(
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

adminRouter.post(
  '/bookings/:id/check-out',
  requirePermission(PermissionKey.BOOKING_CHECKIN_OUT_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const updated = await BookingLifecycleService.checkOutBooking(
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

adminRouter.post(
  '/bookings/:id/offline-payment',
  requirePermission(PermissionKey.PAYMENT_OFFLINE_RECORD_OWN),
  validate(idParamSchema, 'params'),
  validate(offlinePaymentSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const result = await BookingLifecycleService.recordOfflinePayment(
        id,
        req.validatedBody as OfflinePaymentInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:id/refund-request',
  requirePermission(PermissionKey.REFUND_REQUEST_OWN),
  validate(idParamSchema, 'params'),
  validate(initiateRefundSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const refund = await RefundService.requestRefundByAdmin(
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

adminRouter.get(
  '/dashboard',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  validate(z.object({ farmhouseId: uuidSchema }), 'query'),
  async (req, res, next) => {
    try {
      const { farmhouseId } = req.validatedQuery as { farmhouseId: string };
      const summary = await AdminDashboardService.getDashboard(farmhouseId, getAuth(req));
      res.status(200).json({ data: summary });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/notifications',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  async (req, res, next) => {
    try {
      const items = await AdminDashboardService.listAdminNotifications(getAuth(req));
      res.status(200).json({ data: items });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/device-tokens',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  validate(registerDeviceTokenSchema),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const saved = await DeviceTokenService.registerToken(
        auth.userId,
        req.validatedBody as RegisterDeviceTokenInput,
        { ipAddress: auth.ipAddress, correlationId: req.correlationId }
      );
      res.status(201).json({ data: saved });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  '/device-tokens',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  validate(unregisterDeviceTokenSchema),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const body = req.validatedBody as UnregisterDeviceTokenInput;
      await DeviceTokenService.unregisterToken(auth.userId, body.token, {
        ipAddress: auth.ipAddress,
        correlationId: req.correlationId,
      });
      res.status(200).json({ data: { unregistered: true } });
    } catch (err) {
      next(err);
    }
  }
);
