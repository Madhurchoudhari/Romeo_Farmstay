import type { Prisma } from '@prisma/client';
import {
  AvailabilityStatus,
  SETTING_KEYS,
  type PaginatedResult,
  type PublicSearchQuery,
  type SearchFarmhouseItem,
} from '@romeo/shared';
import { getLocalTodayIso } from '../lib/date.js';
import { badRequest } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { formatPaginatedResult } from '../utils/pagination.js';
import { AvailabilityService, validateDateRangeBasic } from './availability.service.js';
import { SettingsService } from './settings.service.js';

// Alternate names for cities (old vs new names) — matched case-insensitively
const LOCATION_ALIASES: Record<string, string[]> = {
  aurangabad: ['chhatrapati sambhajinagar'],
  'chhatrapati sambhajinagar': ['aurangabad'],
};

export class SearchService {
  static async searchFarmhouses(
    query: PublicSearchQuery,
    now: Date = new Date()
  ): Promise<PaginatedResult<SearchFarmhouseItem>> {
    const nights = validateDateRangeBasic(query.check_in, query.check_out);

    // Validate check_in is not in the past (using platform default timezone; per-farmhouse checked in engine)
    const defaultToday = getLocalTodayIso('Asia/Kolkata', now);
    if (query.check_in < defaultToday) {
      throw badRequest('check_in cannot be in the past', {
        check_in: ['check_in must be today or a future date'],
      });
    }

    const [windowDays, allowShorterStay] = await Promise.all([
      SettingsService.getSetting<number>(SETTING_KEYS.NEARBY_SEARCH_WINDOW_DAYS, 3),
      SettingsService.getSetting<boolean>(SETTING_KEYS.ALLOW_SHORTER_STAY_SUGGESTIONS, false),
    ]);

    const where: Prisma.FarmhouseWhereInput = {
      isActive: true,
      isPublished: true,
    };

    if (query.location) {
      const loc = query.location.trim();
      const locLower = loc.toLowerCase();
      // City aliases — e.g. Aurangabad is now Chhatrapati Sambhajinagar
      const aliasTerms = LOCATION_ALIASES[locLower] ?? [];
      const terms = [loc, ...aliasTerms];
      where.OR = terms.flatMap((term) => [
        { city: { contains: term, mode: 'insensitive' as const } },
        { state: { contains: term, mode: 'insensitive' as const } },
        { location: { name: { contains: term, mode: 'insensitive' as const } } },
        { location: { slug: { contains: term.toLowerCase(), mode: 'insensitive' as const } } },
      ]);
    }

    // Fetch matching active/published farmhouses + their base price rule in 2 compact queries (no N+1)
    const farmhouses = await prisma.farmhouse.findMany({
      where,
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        state: true,
        timezone: true,
        bookingMode: true,
        maxGuests: true,
        baseGuests: true,
        allowExtraGuests: true,
        extraGuestLimit: true,
        extraGuestChargePaise: true,
        minNights: true,
        maxNights: true,
        bookingHorizonDays: true,
        checkInTime: true,
        checkOutTime: true,
        isActive: true,
        priceRules: {
          where: { isActive: true, ruleType: 'BASE' },
          orderBy: { priority: 'desc' },
          take: 1,
          select: { amountPaise: true },
        },
      },
    });

    const availabilityMap = await AvailabilityService.evaluateBatchAvailability(
      farmhouses,
      query.check_in,
      query.check_out,
      query.guests,
      windowDays,
      allowShorterStay,
      now
    );

    const items: SearchFarmhouseItem[] = farmhouses.map((fh) => {
      const avail = availabilityMap.get(fh.id) ?? {
        status: AvailabilityStatus.UNAVAILABLE,
        reason: null,
        suggestion: null,
      };
      const baseNightly = fh.priceRules[0]?.amountPaise ?? null;
      const totalEstimate = baseNightly !== null ? baseNightly * nights : null;

      return {
        id: fh.id,
        name: fh.name,
        slug: fh.slug,
        city: fh.city,
        state: fh.state,
        maxGuests: fh.maxGuests,
        allowExtraGuests: fh.allowExtraGuests,
        extraGuestLimit: fh.extraGuestLimit,
        minNights: fh.minNights,
        maxNights: fh.maxNights,
        bookingMode: fh.bookingMode,
        availability_status: avail.status,
        unavailable_reason: avail.reason,
        starting_price_paise: baseNightly,
        total_quote_paise: totalEstimate,
        currency: 'INR',
        suggestion: avail.suggestion,
      };
    });

    // Sort: AVAILABLE first -> UNAVAILABLE with suggestion -> UNAVAILABLE without suggestion
    items.sort((a, b) => {
      const bucketA =
        a.availability_status === AvailabilityStatus.AVAILABLE ? 0 : a.suggestion ? 1 : 2;
      const bucketB =
        b.availability_status === AvailabilityStatus.AVAILABLE ? 0 : b.suggestion ? 1 : 2;
      if (bucketA !== bucketB) return bucketA - bucketB;

      if (query.sort === 'price_asc') {
        return (a.starting_price_paise ?? Number.MAX_SAFE_INTEGER) - (b.starting_price_paise ?? Number.MAX_SAFE_INTEGER);
      }
      if (query.sort === 'price_desc') {
        return (b.starting_price_paise ?? 0) - (a.starting_price_paise ?? 0);
      }
      return a.name.localeCompare(b.name);
    });

    const total = items.length;
    const start = (query.page - 1) * query.limit;
    const paged = items.slice(start, start + query.limit);

    return formatPaginatedResult(paged, total, query.page, query.limit);
  }
}
