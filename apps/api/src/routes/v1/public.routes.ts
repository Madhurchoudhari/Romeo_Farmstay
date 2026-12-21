import { Router } from 'express';
import { z } from 'zod';
import {
  BookingKind,
  createSupportTicketSchema,
  isoDateSchema,
  publicFarmhouseSlugSchema,
  publicQuoteQuerySchema,
  publicSearchQuerySchema,
  slotUsageInputSchema,
  uuidSchema,
  type CreateSupportTicketInput,
  type PublicQuoteQuery,
  type PublicSearchQuery,
  UnavailableReason,
} from '@romeo/shared';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { addDaysIso } from '../../lib/date.js';
import { AvailabilityService } from '../../services/availability.service.js';
import { DayUseService } from '../../services/dayUse.service.js';
import { FarmhouseService } from '../../services/farmhouse.service.js';
import { PricingService } from '../../services/pricing.service.js';
import { PaymentLinkService } from '../../services/paymentLink.service.js';
import { PlatformAdminService } from '../../services/platformAdmin.service.js';
import { SearchService } from '../../services/search.service.js';
import { SupportService } from '../../services/support.service.js';
import { notFound } from '../../lib/errors.js';

const idParamSchema = z.object({ id: uuidSchema });

const calendarQuerySchema = z.object({
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'from must be YYYY-MM-DD')
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'to must be YYYY-MM-DD')
    .optional(),
});

const publicQuoteBodySchema = z
  .object({
    checkIn: isoDateSchema.optional(),
    checkOut: isoDateSchema.optional(),
    guests: z.number().int().min(1).max(200).optional(),
    couponCode: z.string().trim().min(1).max(64).optional(),
    addOnIds: z.array(uuidSchema).default([]),
    bookingKind: z.nativeEnum(BookingKind).default(BookingKind.OVERNIGHT),
    slotUsages: z.array(slotUsageInputSchema).max(60).default([]),
  })
  .superRefine((v, ctx) => {
    if (v.bookingKind === BookingKind.OVERNIGHT) {
      if (!v.checkIn) {
        ctx.addIssue({ code: 'custom', path: ['checkIn'], message: 'Required' });
      }
      if (!v.checkOut) {
        ctx.addIssue({ code: 'custom', path: ['checkOut'], message: 'Required' });
      }
      if (v.guests === undefined) {
        ctx.addIssue({ code: 'custom', path: ['guests'], message: 'Required' });
      }
    }
    if (v.bookingKind === BookingKind.DAY_USE && v.slotUsages.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['slotUsages'],
        message: 'Day-use quote requires at least one slot selection',
      });
    }
  });

const publicSearchRateLimit = createRateLimiter({
  keyPrefix: 'public_search_ip',
  windowSeconds: 60,
  maxRequests: Number(process.env.PUBLIC_SEARCH_RATE_LIMIT_PER_MIN ?? 120),
  message: 'Too many search requests. Please slow down.',
});

const supportTicketRateLimit = createRateLimiter({
  keyPrefix: 'public_support_ip',
  windowSeconds: 60,
  maxRequests: Number(process.env.PUBLIC_SUPPORT_RATE_LIMIT_PER_MIN ?? 10),
  message: 'Too many support requests. Please try again later.',
});

export const publicRouter = Router();

publicRouter.post(
  '/support/tickets',
  supportTicketRateLimit,
  validate(createSupportTicketSchema),
  async (req, res, next) => {
    try {
      const ticket = await SupportService.createTicket(
        req.validatedBody as CreateSupportTicketInput
      );
      res.status(201).json({
        data: {
          id: ticket.id,
          referenceCode: ticket.referenceCode,
          status: ticket.status,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

publicRouter.get(
  '/content',
  async (_req, res, next) => {
    try {
      const content = await PlatformAdminService.getPublicWebsiteContent();
      res.status(200).json({ data: content });
    } catch (err) {
      next(err);
    }
  }
);

publicRouter.get(
  '/config',
  async (_req, res, next) => {
    try {
      const config = await SupportService.getPublicConfig();
      res.status(200).json({ data: config });
    } catch (err) {
      next(err);
    }
  }
);

publicRouter.get(
  '/search',
  publicSearchRateLimit,
  validate(publicSearchQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await SearchService.searchFarmhouses(
        req.validatedQuery as PublicSearchQuery
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

publicRouter.get(
  '/farmhouses/:slug',
  validate(publicFarmhouseSlugSchema, 'params'),
  async (req, res, next) => {
    try {
      const { slug } = req.validatedParams as { slug: string };
      const detail = await FarmhouseService.getPublicFarmhouseBySlug(slug);
      if (!detail) {
        throw notFound('Farmhouse not found');
      }
      res.status(200).json({ data: detail });
    } catch (err) {
      next(err);
    }
  }
);

publicRouter.get(
  '/farmhouses/:id/calendar',
  validate(idParamSchema, 'params'),
  validate(calendarQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const q = req.validatedQuery as { from?: string; to?: string };
      const calendar = await AvailabilityService.getCalendar(id, q.from, q.to);
      res.status(200).json({ data: calendar });
    } catch (err) {
      next(err);
    }
  }
);

publicRouter.get(
  '/farmhouses/:id/quote',
  validate(idParamSchema, 'params'),
  validate(publicQuoteQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const q = req.validatedQuery as PublicQuoteQuery;

      const [availability, quote] = await Promise.all([
        AvailabilityService.checkFarmhouseAvailability(
          id,
          q.check_in,
          q.check_out,
          q.guests
        ),
        PricingService.calculateQuote({
          farmhouseId: id,
          checkIn: q.check_in,
          checkOut: q.check_out,
          guestCount: q.guests,
          couponCode: q.coupon,
          addOnIds: q.add_ons,
        }),
      ]);

      res.status(200).json({
        data: {
          availability_status: availability.available ? 'AVAILABLE' : 'UNAVAILABLE',
          unavailable_reason: availability.unavailableReason,
          quote,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST quote — supports day-use slot selections (GET variant stays overnight-only)
publicRouter.post(
  '/farmhouses/:id/quote',
  validate(idParamSchema, 'params'),
  validate(publicQuoteBodySchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const body = req.validatedBody as z.infer<typeof publicQuoteBodySchema>;
      const bookingKind = body.bookingKind;
      const slotUsages = body.slotUsages;

      const guests = body.guests ?? 1;
      let checkIn = body.checkIn;
      let checkOut = body.checkOut;
      if (bookingKind === BookingKind.DAY_USE) {
        if (slotUsages.length === 0) {
          res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Day-use quote requires slot selections' },
          });
          return;
        }
        const dates = slotUsages.map((u) => u.date).sort();
        checkIn = dates[0]!;
        checkOut = addDaysIso(dates[dates.length - 1]!, 1);
      }

      let availability: {
        available: boolean;
        unavailableReason: UnavailableReason | null;
      };
      if (bookingKind === BookingKind.DAY_USE) {
        const slotCheck = await DayUseService.checkSlotUsagesAvailability(id, slotUsages);
        availability = {
          available: slotCheck.available,
          unavailableReason: slotCheck.available ? null : UnavailableReason.BOOKED,
        };
      } else {
        const nightAvail = await AvailabilityService.checkFarmhouseAvailability(
          id,
          checkIn!,
          checkOut!,
          guests
        );
        availability = nightAvail;
        if (nightAvail.available && slotUsages.length > 0) {
          const slotCheck = await DayUseService.checkSlotUsagesAvailability(id, slotUsages);
          if (!slotCheck.available) {
            availability = {
              ...nightAvail,
              available: false,
              unavailableReason: UnavailableReason.BOOKED,
            };
          }
        }
      }

      const quote = await PricingService.calculateQuote({
        farmhouseId: id,
        checkIn: checkIn!,
        checkOut: checkOut!,
        guestCount: guests,
        couponCode: body.couponCode,
        addOnIds: body.addOnIds,
        bookingKind,
        slotUsages,
      });

      res.status(200).json({
        data: {
          availability_status: availability.available ? 'AVAILABLE' : 'UNAVAILABLE',
          unavailable_reason: availability.unavailableReason ?? null,
          quote,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ---------- Payment Links (public, token-based) ----------

const paymentLinkTokenSchema = z.object({
  token: z.string().trim().min(10).max(64),
});

const paymentLinkPayLimiter = createRateLimiter({
  windowSeconds: 60,
  maxRequests: 20,
  keyPrefix: 'public_payment_link_pay_ip',
  message: 'Too many payment attempts. Please try again later.',
});

publicRouter.get(
  '/payment-links/:token',
  validate(paymentLinkTokenSchema, 'params'),
  async (req, res, next) => {
    try {
      const { token } = req.validatedParams as { token: string };
      const link = await PaymentLinkService.getPublic(token);
      res.status(200).json({ data: link });
    } catch (err) {
      next(err);
    }
  }
);

publicRouter.post(
  '/payment-links/:token/pay',
  paymentLinkPayLimiter,
  validate(paymentLinkTokenSchema, 'params'),
  async (req, res, next) => {
    try {
      const { token } = req.validatedParams as { token: string };
      const order = await PaymentLinkService.createPublicOrder(token);
      res.status(200).json({ data: order });
    } catch (err) {
      next(err);
    }
  }
);

// Dev-only: simulate a successful payment (mock gateway environments)
publicRouter.post(
  '/payment-links/:token/dev-pay',
  paymentLinkPayLimiter,
  validate(paymentLinkTokenSchema, 'params'),
  async (req, res, next) => {
    try {
      const { token } = req.validatedParams as { token: string };
      const link = await PaymentLinkService.devConfirmPayment(token);
      res.status(200).json({ data: link });
    } catch (err) {
      next(err);
    }
  }
);
