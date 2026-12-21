import { Router } from 'express';
import { z } from 'zod';
import {
  PermissionKey,
  adminApproveBookingSchema,
  adminCancelBookingSchema,
  adminRejectBookingSchema,
  calendarRangeQuerySchema,
  createCouponSchema,
  createDateBlockSchema,
  createDayUseSlotSchema,
  createManualBookingSchema,
  createPriceRuleSchema,
  initiateRefundSchema,
  listBookingsQuerySchema,
  listCouponsQuerySchema,
  offlinePaymentSchema,
  registerDeviceTokenSchema,
  unregisterDeviceTokenSchema,
  updateCouponSchema,
  updateDayUseSlotSchema,
  setFarmhouseAmenitiesSchema,
  updateFarmhouseBookingSettingsSchema,
  updateFarmhousePolicySchema,
  updateOwnFarmhouseSchema,
  updatePriceRuleSchema,
  createPaymentLinkSchema,
  listPaymentLinksQuerySchema,
  uuidSchema,
  type AdminApproveBookingInput,
  type AdminCancelBookingInput,
  type AdminRejectBookingInput,
  type CalendarRangeQuery,
  type CreateCouponInput,
  type CreateDateBlockInput,
  type CreateDayUseSlotInput,
  type CreateManualBookingInput,
  type CreatePriceRuleInput,
  type InitiateRefundInput,
  type ListBookingsQuery,
  type ListCouponsQuery,
  type OfflinePaymentInput,
  type RegisterDeviceTokenInput,
  type UnregisterDeviceTokenInput,
  type SetFarmhouseAmenitiesInput,
  type UpdateCouponInput,
  type UpdateDayUseSlotInput,
  type UpdateFarmhouseBookingSettingsInput,
  type UpdateFarmhousePolicyInput,
  type UpdateOwnFarmhouseInput,
  type UpdatePriceRuleInput,
  type CreatePaymentLinkInput,
  type ListPaymentLinksQuery,
} from '@romeo/shared';
import { authenticate, getAuth, requirePermission } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  adminReportQuerySchema,
  AdminInsightsService,
  adminTransactionsQuerySchema,
} from '../../services/adminInsights.service.js';
import { AdminDashboardService } from '../../services/adminDashboard.service.js';
import { BookingService, maskBookingCustomerContacts } from '../../services/booking.service.js';
import { BookingLifecycleService } from '../../services/bookingLifecycle.service.js';
import { CalendarAdminService } from '../../services/calendarAdmin.service.js';
import { CouponService } from '../../services/coupon.service.js';
import { DayUseService } from '../../services/dayUse.service.js';
import { DeviceTokenService } from '../../services/deviceToken.service.js';
import { FarmhouseService } from '../../services/farmhouse.service.js';
import { ManualBookingService } from '../../services/manualBooking.service.js';
import { PaymentLinkService } from '../../services/paymentLink.service.js';
import { RefundService } from '../../services/refund.service.js';
import { TenantScopeService } from '../../services/tenantAccess.service.js';
import { staffRouter } from './staff.routes.js';

const idParamSchema = z.object({ id: uuidSchema });
const ruleParamSchema = z.object({ id: uuidSchema, ruleId: uuidSchema });
const blockParamSchema = z.object({ id: uuidSchema, blockId: uuidSchema });
const slotParamSchema = z.object({ id: uuidSchema, slotId: uuidSchema });
const couponParamSchema = z.object({ id: uuidSchema, couponId: uuidSchema });

export const adminRouter = Router();

adminRouter.use(authenticate);
adminRouter.use(staffRouter);

adminRouter.get(
  '/farmhouses',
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
  '/amenities',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  async (req, res, next) => {
    try {
      const amenities = await FarmhouseService.listAmenities();
      res.status(200).json({ data: amenities });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/farmhouses/:id/amenities',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const amenityIds = await FarmhouseService.getFarmhouseAmenityIds(id, getAuth(req));
      res.status(200).json({ data: { amenityIds } });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.put(
  '/farmhouses/:id/amenities',
  requirePermission(PermissionKey.FARMHOUSE_UPDATE_OWN),
  validate(idParamSchema, 'params'),
  validate(setFarmhouseAmenitiesSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const result = await FarmhouseService.setFarmhouseAmenities(
        id,
        req.validatedBody as SetFarmhouseAmenitiesInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/farmhouses/:id/policy',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const policy = await FarmhouseService.getFarmhousePolicy(id, getAuth(req));
      res.status(200).json({ data: policy });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.put(
  '/farmhouses/:id/policy',
  requirePermission(PermissionKey.FARMHOUSE_UPDATE_OWN),
  validate(idParamSchema, 'params'),
  validate(updateFarmhousePolicySchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const policy = await FarmhouseService.upsertFarmhousePolicy(
        id,
        req.validatedBody as UpdateFarmhousePolicyInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: policy });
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

adminRouter.post(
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
  '/farmhouses/:id/day-use-slots',
  requirePermission(PermissionKey.PRICING_MANAGE_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const slots = await DayUseService.listSlots(id, getAuth(req));
      res.status(200).json({ data: slots });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/farmhouses/:id/day-use-slots',
  requirePermission(PermissionKey.PRICING_MANAGE_OWN),
  validate(idParamSchema, 'params'),
  validate(createDayUseSlotSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const created = await DayUseService.createSlot(
        id,
        req.validatedBody as CreateDayUseSlotInput,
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
  '/farmhouses/:id/day-use-slots/:slotId',
  requirePermission(PermissionKey.PRICING_MANAGE_OWN),
  validate(slotParamSchema, 'params'),
  validate(updateDayUseSlotSchema),
  async (req, res, next) => {
    try {
      const { id, slotId } = req.validatedParams as { id: string; slotId: string };
      const updated = await DayUseService.updateSlot(
        id,
        slotId,
        req.validatedBody as UpdateDayUseSlotInput,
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
  '/farmhouses/:id/day-use-slots/:slotId',
  requirePermission(PermissionKey.PRICING_MANAGE_OWN),
  validate(slotParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id, slotId } = req.validatedParams as { id: string; slotId: string };
      const result = await DayUseService.deleteSlot(id, slotId, getAuth(req), req.correlationId);
      res.status(200).json({ data: result });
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

adminRouter.get(
  '/farmhouses/:id/coupons',
  requirePermission(PermissionKey.COUPON_MANAGE),
  validate(idParamSchema, 'params'),
  validate(listCouponsQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const { id } = req.validatedParams as { id: string };
      TenantScopeService.assertFarmhouseAccess(auth, id);
      const result = await CouponService.listCoupons(req.validatedQuery as ListCouponsQuery, {
        farmhouseId: id,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/farmhouses/:id/coupons',
  requirePermission(PermissionKey.COUPON_MANAGE),
  validate(idParamSchema, 'params'),
  validate(createCouponSchema),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const { id } = req.validatedParams as { id: string };
      TenantScopeService.assertFarmhouseAccess(auth, id);
      const created = await CouponService.createCoupon(
        req.validatedBody as CreateCouponInput,
        id,
        auth,
        req.correlationId
      );
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/farmhouses/:id/coupons/:couponId',
  requirePermission(PermissionKey.COUPON_MANAGE),
  validate(couponParamSchema, 'params'),
  validate(updateCouponSchema),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const { id, couponId } = req.validatedParams as { id: string; couponId: string };
      TenantScopeService.assertFarmhouseAccess(auth, id);
      const updated = await CouponService.updateCoupon(
        couponId,
        req.validatedBody as UpdateCouponInput,
        auth,
        req.correlationId,
        id
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  '/farmhouses/:id/coupons/:couponId',
  requirePermission(PermissionKey.COUPON_MANAGE),
  validate(couponParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const { id, couponId } = req.validatedParams as { id: string; couponId: string };
      TenantScopeService.assertFarmhouseAccess(auth, id);
      await CouponService.deleteCoupon(couponId, auth, req.correlationId, id);
      res.status(200).json({ data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/customers',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_FARMHOUSE),
  validate(z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
  }), 'query'),
  async (req, res, next) => {
    try {
      const q = req.validatedQuery as { page: number; limit: number; search?: string };
      const result = await AdminInsightsService.listCustomers(getAuth(req), {
        page: q.page,
        limit: q.limit,
        search: q.search,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/customers/:id/bookings',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_FARMHOUSE),
  validate(z.object({ id: uuidSchema }), 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const bookings = await AdminInsightsService.listCustomerBookings(getAuth(req), id);
      res.status(200).json({ data: bookings });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/payments',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_FARMHOUSE),
  validate(adminTransactionsQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await AdminInsightsService.listPayments(
        getAuth(req),
        req.validatedQuery as z.infer<typeof adminTransactionsQuerySchema>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/reports/summary',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_FARMHOUSE),
  validate(adminReportQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const summary = await AdminInsightsService.getReportsSummary(
        getAuth(req),
        req.validatedQuery as z.infer<typeof adminReportQuerySchema>
      );
      res.status(200).json({ data: summary });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/coupons/:couponId/usage',
  requirePermission(PermissionKey.COUPON_MANAGE),
  validate(z.object({ couponId: uuidSchema }), 'params'),
  async (req, res, next) => {
    try {
      const { couponId } = req.validatedParams as { couponId: string };
      const usage = await CouponService.getCouponUsage(couponId, getAuth(req));
      res.status(200).json({ data: usage });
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
      const auth = getAuth(req);
      const result = await BookingLifecycleService.approveRequest(
        id,
        req.validatedBody as AdminApproveBookingInput,
        auth,
        req.correlationId
      );
      res.status(200).json({
        data: { ...result, booking: maskBookingCustomerContacts(result.booking, auth) },
      });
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
      const auth = getAuth(req);
      const result = await BookingLifecycleService.rejectRequest(
        id,
        req.validatedBody as AdminRejectBookingInput,
        auth,
        req.correlationId
      );
      res.status(200).json({ data: maskBookingCustomerContacts(result, auth) });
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
      const auth = getAuth(req);
      const result = await BookingLifecycleService.cancelByAdmin(
        id,
        req.validatedBody as AdminCancelBookingInput,
        auth,
        req.correlationId
      );
      res.status(200).json({
        data: { ...result, booking: maskBookingCustomerContacts(result.booking, auth) },
      });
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
      const auth = getAuth(req);
      const updated = await BookingLifecycleService.checkInBooking(
        id,
        auth,
        req.correlationId
      );
      res.status(200).json({ data: maskBookingCustomerContacts(updated, auth) });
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
      const auth = getAuth(req);
      const updated = await BookingLifecycleService.checkOutBooking(
        id,
        auth,
        req.correlationId
      );
      res.status(200).json({ data: maskBookingCustomerContacts(updated, auth) });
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
      const auth = getAuth(req);
      const result = await BookingLifecycleService.recordOfflinePayment(
        id,
        req.validatedBody as OfflinePaymentInput,
        auth,
        req.correlationId
      );
      res.status(200).json({
        data: { ...result, booking: maskBookingCustomerContacts(result.booking, auth) },
      });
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
  '/notifications/:id/read',
  requirePermission(PermissionKey.FARMHOUSE_VIEW_OWN),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      await AdminDashboardService.markAdminNotificationRead(id, getAuth(req));
      res.status(200).json({ data: { read: true } });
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

// ---------- Payment Links ----------

adminRouter.get(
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

adminRouter.post(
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

adminRouter.post(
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
