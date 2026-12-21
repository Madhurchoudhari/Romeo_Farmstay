export const DEFAULT_CURRENCY = 'INR';
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

/**
 * Configurable setting keys corresponding to "Decision required" items in docs/SRS.md.
 * Stored in the `settings` table (GLOBAL or FARMHOUSE scope) so nothing is hardcoded.
 */
export const SETTING_KEYS = {
  DEFAULT_BOOKING_MODE: 'booking.default_mode',
  HOLD_TTL_MINUTES: 'booking.hold_ttl_minutes',
  REQUEST_EXPIRY_MINUTES: 'booking.request_expiry_minutes',
  MAX_NIGHTS_DEFAULT: 'booking.max_nights',
  BOOKING_HORIZON_DAYS_DEFAULT: 'booking.horizon_days',
  PAYMENT_LINK_EXPIRY_MINUTES: 'booking.payment_link_expiry_minutes',
  PAYMENT_RECONCILIATION_STALE_MINUTES: 'payment.reconciliation_stale_minutes',
  ADVANCE_PAYMENT_POLICY: 'payment.advance_policy',
  CANCELLATION_POLICY_DEFAULTS: 'cancellation.default_policy',
  TAX_AND_FEE_RULES: 'pricing.tax_and_fees',
  SEASONAL_PRECEDENCE: 'pricing.seasonal_precedence',
  ROUNDING_RULE: 'pricing.rounding_rule',
  NEARBY_SEARCH_WINDOW_DAYS: 'search.nearby_window_days',
  ALLOW_SHORTER_STAY_SUGGESTIONS: 'search.allow_shorter_stay_suggestions',
  SUBSCRIPTION_GRACE_DAYS: 'subscription.grace_days',
  SUBSCRIPTION_REQUIRED_FOR_LISTING: 'subscription.required_for_listing',
  NOTIFICATION_CHANNELS: 'notifications.channels',
  SUPPORT_PHONE: 'support.phone',
  WEBSITE_CONTENT: 'website.content',
  SETTLEMENT_COMMISSION_PERCENT: 'settlement.commission_percent',
} as const;
