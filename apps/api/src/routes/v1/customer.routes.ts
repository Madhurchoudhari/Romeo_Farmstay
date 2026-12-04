import { Router } from 'express';
import { z } from 'zod';
import {
  PermissionKey,
  cancelBookingSchema,
  checkoutSchema,
  createHoldV2Schema,
  listCustomerBookingsQuerySchema,
  updateCustomerProfileSchema,
  uuidSchema,
  type CancelBookingInput,
  type CheckoutInput,
  type CreateHoldV2Input,
  type ListCustomerBookingsQuery,
  type UpdateCustomerProfileInput,
} from '@romeo/shared';
import { authenticate, getAuth, requirePermission } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { BookingService } from '../../services/booking.service.js';
import { BookingLifecycleService } from '../../services/bookingLifecycle.service.js';
import { CheckoutService } from '../../services/checkout.service.js';
import { CustomerService } from '../../services/customer.service.js';
import { HoldService } from '../../services/hold.service.js';

const idParamSchema = z.object({ id: uuidSchema });

const customerHoldRateLimit = createRateLimiter({
  keyPrefix: 'customer_holds',
  windowSeconds: 60,
  maxRequests: Number(process.env.CUSTOMER_CHECKOUT_RATE_LIMIT_PER_MIN ?? 60),
  keyFn: (req) => req.auth?.userId ?? req.ip ?? 'unknown',
  message: 'Too many hold requests. Please wait a moment.',
});

const customerCheckoutRateLimit = createRateLimiter({
  keyPrefix: 'customer_checkout',
  windowSeconds: 60,
  maxRequests: Number(process.env.CUSTOMER_CHECKOUT_RATE_LIMIT_PER_MIN ?? 60),
  keyFn: (req) => req.auth?.userId ?? req.ip ?? 'unknown',
  message: 'Too many checkout attempts. Please wait a moment.',
});

export const customerRouter = Router();

customerRouter.use(authenticate);

customerRouter.get(
  '/bookings',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_CUSTOMER),
  validate(listCustomerBookingsQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await BookingService.listCustomerBookings(
        req.validatedQuery as ListCustomerBookingsQuery,
        getAuth(req)
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.get(
  '/profile',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_CUSTOMER),
  async (req, res, next) => {
    try {
      const profile = await CustomerService.getProfile(getAuth(req));
      res.status(200).json({ data: profile });
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.patch(
  '/profile',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_CUSTOMER),
  validate(updateCustomerProfileSchema),
  async (req, res, next) => {
    try {
      const profile = await CustomerService.updateProfile(
        req.validatedBody as UpdateCustomerProfileInput,
        getAuth(req)
      );
      res.status(200).json({ data: profile });
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.get(
  '/bookings/:id',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_CUSTOMER),
  validate(idParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const booking = await BookingService.getCustomerBookingById(id, getAuth(req));
      res.status(200).json({ data: booking });
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.post(
  '/holds',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_CUSTOMER),
  customerHoldRateLimit,
  validate(createHoldV2Schema),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const body = req.validatedBody as CreateHoldV2Input;
      const headerKey = req.header('idempotency-key');
      const idempotencyKey =
        body.idempotencyKey ?? (headerKey && headerKey.trim().length > 0 ? headerKey.trim() : undefined);

      const hold = await HoldService.createHold(
        { ...body, idempotencyKey },
        auth.userId,
        {
          ipAddress: auth.ipAddress,
          correlationId: req.correlationId,
        }
      );
      res.status(201).json({ data: hold });
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.post(
  '/checkout',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_CUSTOMER),
  customerCheckoutRateLimit,
  validate(checkoutSchema),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const body = req.validatedBody as CheckoutInput;
      const headerKey = req.header('idempotency-key');
      const idempotencyKey =
        body.idempotencyKey ?? (headerKey && headerKey.trim().length > 0 ? headerKey.trim() : undefined);

      const result = await CheckoutService.checkout(
        { ...body, idempotencyKey },
        auth.userId,
        {
          ipAddress: auth.ipAddress,
          correlationId: req.correlationId,
        }
      );
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.get(
  '/bookings/:ref/status',
  requirePermission(PermissionKey.BOOKING_VIEW_OWN_CUSTOMER),
  async (req, res, next) => {
    try {
      const ref = String(req.params.ref ?? '');
      const status = await BookingLifecycleService.getBookingStatusByRef(ref, getAuth(req));
      res.status(200).json({ data: status });
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.post(
  '/bookings/:id/cancel',
  requirePermission(PermissionKey.BOOKING_CANCEL_OWN_CUSTOMER),
  validate(idParamSchema, 'params'),
  validate(cancelBookingSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const result = await BookingLifecycleService.cancelByCustomer(
        id,
        req.validatedBody as CancelBookingInput,
        getAuth(req),
        req.correlationId
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);
