export enum RoleName {
  SUPER_ADMIN = 'SUPER_ADMIN',
  FARMHOUSE_ADMIN = 'FARMHOUSE_ADMIN',
  CUSTOMER = 'CUSTOMER',
}

export enum PermissionKey {
  FARMHOUSE_CREATE = 'farmhouse:create',
  FARMHOUSE_UPDATE_ANY = 'farmhouse:update_any',
  FARMHOUSE_DEACTIVATE = 'farmhouse:deactivate',
  FARMHOUSE_VIEW_ANY = 'farmhouse:view_any',
  FARMHOUSE_VIEW_OWN = 'farmhouse:view_own',
  FARMHOUSE_UPDATE_OWN = 'farmhouse:update_own',
  ADMIN_CREATE = 'admin:create',
  ADMIN_ASSIGN = 'admin:assign',
  ADMIN_UPDATE_STATUS = 'admin:update_status',
  ADMIN_UPDATE = 'admin:update',
  ADMIN_DELETE = 'admin:delete',
  BOOKING_VIEW_ANY = 'booking:view_any',
  BOOKING_VIEW_OWN_FARMHOUSE = 'booking:view_own_farmhouse',
  BOOKING_VIEW_OWN_CUSTOMER = 'booking:view_own_customer',
  MEDIA_VIEW_PRIVATE_OWN_FARMHOUSE = 'media:view_private_own_farmhouse',
  CALENDAR_MANAGE_OWN = 'calendar:manage_own',
  PRICING_MANAGE_OWN = 'pricing:manage_own',
  COUPON_MANAGE = 'coupon:manage',
  BOOKING_SETTINGS_MANAGE_OWN = 'booking_settings:manage_own',
  BOOKING_APPROVE_REJECT_OWN = 'booking:approve_reject_own',
  BOOKING_CANCEL_OWN_CUSTOMER = 'booking:cancel_own_customer',
  BOOKING_CANCEL_OWN_FARMHOUSE = 'booking:cancel_own_farmhouse',
  BOOKING_CHECKIN_OUT_OWN = 'booking:checkin_out_own',
  BOOKING_CREATE_MANUAL = 'booking:create_manual',
  PAYMENT_OFFLINE_RECORD_OWN = 'payment:offline_record_own',
  REFUND_REQUEST_OWN = 'refund:request_own',
  REFUND_INITIATE_ANY = 'refund:initiate_any',
  SETTINGS_MANAGE = 'settings:manage',
  STAFF_MANAGE = 'staff:manage',
  SETTLEMENT_MANAGE = 'settlement:manage',
  PAYMENT_LINK_MANAGE = 'payment:link_manage',
  CHAT_USE = 'chat:use',
}

export enum BookingState {
  DRAFT = 'DRAFT',
  CHECKOUT = 'CHECKOUT',
  HOLD = 'HOLD',
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  REQUESTED = 'REQUESTED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CONFIRMED = 'CONFIRMED',
  CHECKED_IN = 'CHECKED_IN',
  COMPLETED = 'COMPLETED',
  REVIEW_ELIGIBLE = 'REVIEW_ELIGIBLE',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
  FAILED = 'FAILED',
  ABANDONED = 'ABANDONED',
  DISPUTED = 'DISPUTED',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED',
  REFUND_REVIEW = 'REFUND_REVIEW',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  CLOSED = 'CLOSED',
}

export enum PaymentState {
  NOT_STARTED = 'NOT_STARTED',
  INITIATED = 'INITIATED',
  AUTHORIZED = 'AUTHORIZED',
  CAPTURED = 'CAPTURED',
  PAID = 'PAID',
  FAILED = 'FAILED',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  REFUND_PENDING = 'REFUND_PENDING',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
  REFUNDED = 'REFUNDED',
  UNKNOWN = 'UNKNOWN',
  RECONCILIATION_REQUIRED = 'RECONCILIATION_REQUIRED',
}

export enum BookingMode {
  INSTANT = 'INSTANT',
  REQUEST_TO_BOOK = 'REQUEST_TO_BOOK',
}

export enum HoldStatus {
  ACTIVE = 'ACTIVE',
  RELEASED = 'RELEASED',
  EXPIRED = 'EXPIRED',
  CONVERTED = 'CONVERTED',
}

export const BookingKind = {
  OVERNIGHT: 'OVERNIGHT',
  DAY_USE: 'DAY_USE',
} as const;
export type BookingKind = (typeof BookingKind)[keyof typeof BookingKind];

export enum PriceRuleType {
  BASE = 'BASE',
  WEEKEND = 'WEEKEND',
  SEASONAL = 'SEASONAL',
  HOLIDAY = 'HOLIDAY',
  EXTRA_GUEST = 'EXTRA_GUEST',
}

export enum SettingScope {
  GLOBAL = 'GLOBAL',
  FARMHOUSE = 'FARMHOUSE',
}

export enum ErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  DATE_CONFLICT = 'DATE_CONFLICT',
  USER_DISABLED = 'USER_DISABLED',
  SESSION_REVOKED = 'SESSION_REVOKED',
  RATE_LIMITED = 'RATE_LIMITED',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}

export enum AvailabilityStatus {
  AVAILABLE = 'AVAILABLE',
  UNAVAILABLE = 'UNAVAILABLE',
}

export enum UnavailableReason {
  BOOKED = 'BOOKED',
  BLOCKED = 'BLOCKED',
  MIN_STAY = 'MIN_STAY',
  MAX_STAY = 'MAX_STAY',
  HORIZON = 'HORIZON',
  CAPACITY = 'CAPACITY',
}

export enum DiscountType {
  PERCENTAGE = 'PERCENTAGE',
  FIXED = 'FIXED',
}

export enum RoundingRule {
  NONE = 'NONE',
  NEAREST_RUPEE = 'NEAREST_RUPEE',
  CEIL_RUPEE = 'CEIL_RUPEE',
  FLOOR_RUPEE = 'FLOOR_RUPEE',
}

export enum NotificationChannel {
  SMS = 'SMS',
  EMAIL = 'EMAIL',
  PUSH = 'PUSH',
}

export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  DEAD = 'DEAD',
}

export enum NotificationTemplate {
  BOOKING_CONFIRMED = 'BOOKING_CONFIRMED',
  REQUEST_RECEIVED = 'REQUEST_RECEIVED',
  REQUEST_APPROVED = 'REQUEST_APPROVED',
  REQUEST_REJECTED = 'REQUEST_REJECTED',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  BOOKING_CANCELLED = 'BOOKING_CANCELLED',
  REFUND_UPDATE = 'REFUND_UPDATE',
  CHAT_MESSAGE = 'CHAT_MESSAGE',
}

export enum DevicePlatform {
  ANDROID = 'ANDROID',
  IOS = 'IOS',
}
