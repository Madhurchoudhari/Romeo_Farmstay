import { Platform } from 'react-native';
import type {
  AdminApproveBookingInput,
  AdminCancelBookingInput,
  AdminLoginInput,
  AdminRejectBookingInput,
  BookingState,
  ChangePasswordInput,
  CreateDateBlockInput,
  InitiateRefundInput,
  OfflinePaymentInput,
  PaginatedResult,
  PaymentState,
  RegisterDeviceTokenInput,
  RoleName,
  UnregisterDeviceTokenInput,
} from '@romeo/shared';

export interface MobileAuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  roles: RoleName[];
}

export interface MobileSessionResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: MobileAuthUser;
}

export interface MobileFarmhouse {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  timezone: string;
}

export interface MobileBookingItem {
  id: string;
  referenceCode: string;
  farmhouseId: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  bookingState: BookingState;
  paymentState: PaymentState;
  totalPaise: number;
  paidPaise: number;
  amountDueNow: number;
  amountDueLater: number;
  customerName: string | null;
  customerPhone: string | null;
  customer: { id: string; fullName: string; phone: string | null; email: string | null };
  farmhouse: { id: string; name: string; slug: string };
}

export interface MobileBookingDetail extends MobileBookingItem {
  statusHistory: Array<{
    id: string;
    toState: BookingState;
    reason: string | null;
    createdAt: string;
  }>;
}

export interface DashboardSummary {
  farmhouseId: string;
  farmhouseName: string;
  localDate: string;
  pendingRequestsCount: number;
  arrivalsToday: Array<{
    id: string;
    referenceCode: string;
    customerName: string | null;
    guestCount: number;
    bookingState: BookingState;
  }>;
  departuresToday: Array<{
    id: string;
    referenceCode: string;
    customerName: string | null;
    guestCount: number;
    bookingState: BookingState;
  }>;
  upcomingStays: Array<{
    id: string;
    referenceCode: string;
    customerName: string | null;
    checkIn: string;
    checkOut: string;
    bookingState: BookingState;
    paymentState: PaymentState;
    totalPaise: number;
    paidPaise: number;
  }>;
  occupancyPercent30d: number;
  totalCollectedPaise: number;
  totalBookedPaise: number;
}

export interface CalendarData {
  bookings: Array<{
    id: string;
    referenceCode: string;
    checkIn: string;
    checkOut: string;
    guestCount: number;
  }>;
  holds: Array<{ id: string; checkIn: string; checkOut: string; guestCount: number }>;
  blocks: Array<{ id: string; checkIn: string; checkOut: string; reason: string | null }>;
}

export interface NotificationItem {
  id: string;
  bookingId: string | null;
  channel: string;
  template: string;
  status: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export class MobileApiError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'MobileApiError';
    this.status = status;
  }
}

const DEFAULT_API_BASE =
  Platform.OS === 'android' ? 'http://10.0.2.2:4000/api/v1' : 'http://localhost:4000/api/v1';

const API_BASE: string =
  (process.env.EXPO_PUBLIC_API_URL as string | undefined) ?? DEFAULT_API_BASE;

type TokenProvider = {
  getAccessToken: () => string | null;
  refreshSession: () => Promise<string | null>;
  onUnauthorized: () => void;
};

let tokenProvider: TokenProvider = {
  getAccessToken: () => null,
  refreshSession: () => Promise.resolve(null),
  onUnauthorized: () => undefined,
};

export function configureMobileApiAuth(provider: TokenProvider): void {
  tokenProvider = provider;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = tokenProvider.getAccessToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    const newAccess = await tokenProvider.refreshSession();
    if (newAccess) {
      return requestJson<T>(path, options, false);
    }
    tokenProvider.onUnauthorized();
    throw new MobileApiError(401, 'Your session has expired. Please sign in again.');
  }

  const payload = (await res.json().catch(() => null)) as
    | { error?: { message?: string }; data?: unknown }
    | null;

  if (!res.ok) {
    throw new MobileApiError(res.status, payload?.error?.message ?? 'Unable to complete request.');
  }

  return payload as T;
}

export const mobileApi = {
  login(input: AdminLoginInput) {
    return requestJson<{ data: MobileSessionResponse }>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  refresh(refreshToken: string) {
    return requestJson<{ data: MobileSessionResponse }>(
      '/auth/refresh',
      { method: 'POST', body: JSON.stringify({ refreshToken }) },
      false
    );
  },
  logout() {
    return requestJson<{ data: { revoked: boolean } }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ allSessions: false }),
    });
  },
  changePassword(input: ChangePasswordInput) {
    return requestJson<{ data: { updated: boolean } }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  listSessions() {
    return requestJson<{
      data: Array<{ id: string; userAgent: string | null; ipAddress: string | null; createdAt: string }>;
    }>('/auth/sessions');
  },
  revokeSession(id: string) {
    return requestJson<{ data: { revoked: boolean } }>(`/auth/sessions/${id}`, {
      method: 'DELETE',
    });
  },
  getMyFarmhouses() {
    return requestJson<{ data: MobileFarmhouse[] }>('/admin/farmhouses');
  },
  getDashboard(farmhouseId: string) {
    return requestJson<{ data: DashboardSummary }>(
      `/admin/dashboard?farmhouseId=${encodeURIComponent(farmhouseId)}`
    );
  },
  listBookings(params: {
    farmhouseId?: string;
    bookingState?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.farmhouseId) qs.set('farmhouseId', params.farmhouseId);
    if (params.bookingState) qs.set('bookingState', params.bookingState);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return requestJson<PaginatedResult<MobileBookingItem>>(`/admin/bookings?${qs.toString()}`);
  },
  getBookingDetail(id: string) {
    return requestJson<{ data: MobileBookingDetail }>(`/admin/bookings/${id}`);
  },
  approveBooking(id: string, input: AdminApproveBookingInput, idempotencyKey: string) {
    return requestJson<{ data: { booking: MobileBookingDetail } }>(`/admin/bookings/${id}/approve`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(input),
    });
  },
  rejectBooking(id: string, input: AdminRejectBookingInput, idempotencyKey: string) {
    return requestJson<{ data: MobileBookingDetail }>(`/admin/bookings/${id}/reject`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(input),
    });
  },
  cancelBooking(id: string, input: AdminCancelBookingInput, idempotencyKey: string) {
    return requestJson<{ data: { booking: MobileBookingDetail } }>(`/admin/bookings/${id}/cancel`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(input),
    });
  },
  checkInBooking(id: string, idempotencyKey: string) {
    return requestJson<{ data: MobileBookingDetail }>(`/admin/bookings/${id}/check-in`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  },
  checkOutBooking(id: string, idempotencyKey: string) {
    return requestJson<{ data: MobileBookingDetail }>(`/admin/bookings/${id}/check-out`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  },
  recordOfflinePayment(id: string, input: OfflinePaymentInput, idempotencyKey: string) {
    return requestJson<{ data: { booking: MobileBookingDetail } }>(
      `/admin/bookings/${id}/offline-payment`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(input),
      }
    );
  },
  requestRefund(id: string, input: InitiateRefundInput, idempotencyKey: string) {
    return requestJson<{ data: { id: string } }>(`/admin/bookings/${id}/refund-request`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(input),
    });
  },
  getCalendar(farmhouseId: string, from: string, to: string) {
    return requestJson<{ data: CalendarData }>(
      `/admin/farmhouses/${farmhouseId}/calendar?from=${from}&to=${to}`
    );
  },
  createDateBlock(farmhouseId: string, input: CreateDateBlockInput) {
    return requestJson<{ data: { id: string } }>(`/admin/farmhouses/${farmhouseId}/date-blocks`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  deleteDateBlock(farmhouseId: string, blockId: string) {
    return requestJson<{ data: { deleted: boolean } }>(
      `/admin/farmhouses/${farmhouseId}/date-blocks/${blockId}`,
      { method: 'DELETE' }
    );
  },
  listNotifications() {
    return requestJson<{ data: NotificationItem[] }>('/admin/notifications');
  },
  registerDeviceToken(input: RegisterDeviceTokenInput) {
    return requestJson<{ data: { id: string } }>('/admin/device-tokens', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  unregisterDeviceToken(input: UnregisterDeviceTokenInput) {
    return requestJson<{ data: { unregistered: boolean } }>('/admin/device-tokens', {
      method: 'DELETE',
      body: JSON.stringify(input),
    });
  },
};
