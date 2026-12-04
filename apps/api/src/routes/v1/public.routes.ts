import { Router } from 'express';
import { z } from 'zod';
import {
  publicFarmhouseSlugSchema,
  publicQuoteQuerySchema,
  publicSearchQuerySchema,
  uuidSchema,
  type PublicQuoteQuery,
  type PublicSearchQuery,
} from '@romeo/shared';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { AvailabilityService } from '../../services/availability.service.js';
import { FarmhouseService } from '../../services/farmhouse.service.js';
import { PricingService } from '../../services/pricing.service.js';
import { SearchService } from '../../services/search.service.js';
import { notFound } from '../../lib/errors.js';

const idParamSchema = z.object({ id: uuidSchema });

const publicSearchRateLimit = createRateLimiter({
  keyPrefix: 'public_search_ip',
  windowSeconds: 60,
  maxRequests: Number(process.env.PUBLIC_SEARCH_RATE_LIMIT_PER_MIN ?? 120),
  message: 'Too many search requests. Please slow down.',
});

export const publicRouter = Router();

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
