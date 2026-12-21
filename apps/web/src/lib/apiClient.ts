import type {
  BookingKind,
  BookingState,
  CancelBookingInput,
  CheckoutInput,
  CreateHoldV2Input,
  OtpRequestInput,
  OtpVerifyInput,
  PaginatedResult,
  FarmhouseCalendar,
  PaymentState,
  PublicFarmhouseDetail,
  QuoteBreakdown,
  SearchFarmhouseItem,
  SlotUsageInput,
} from '@romeo/shared';

export class WebApiError extends Error {
  public readonly status: number;
  public readonly fieldErrors?: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = 'WebApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function getApiBase(): string {
  if (typeof window === 'undefined') {
    return `${process.env.API_INTERNAL_URL ?? 'http://localhost:4000'}/api/v1`;
  }
  return process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api/v1';
}

async function fetchApi<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${getApiBase()}${path}`, { ...options, headers });
  const json = (await res.json().catch(() => null)) as
    | { error?: { message?: string; details?: Record<string, string[]> }; data?: unknown }
    | null;

  if (!res.ok) {
    throw new WebApiError(
      res.status,
      json?.error?.message ?? 'Something went wrong. Please try again.',
      json?.error?.details
    );
  }
  return json as T;
}

export interface CheckoutApiResult {
  bookingId: string;
  referenceCode: string;
  booking_state: BookingState;
  payment_state: PaymentState;
  booking_mode: string;
  amount_due_now: number;
  amount_due_later: number;
  total_paise: number;
  currency: string;
  expires_at: string | null;
  razorpayOrder: {
    id: string;
    amount: number;
    currency: string;
    paymentSessionId?: string;
    mode?: string;
  } | null;
}

export interface PaymentLinkPublicView {
  token: string;
  status: string;
  amountPaise: number;
  currency: string;
  note: string | null;
  guestName: string | null;
  expiresAt: string;
  paidAt: string | null;
  farmhouse: { name: string; slug: string; city: string | null };
  bookingReference: string | null;
}

export interface BookingStatusApiResult {
  bookingId: string;
  referenceCode: string;
  booking_state: BookingState;
  payment_state: PaymentState;
  amount_due_now: number;
  amount_due_later: number;
  expires_at: string | null;
}

export interface CustomerBookingDetail {
  id: string;
  referenceCode: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  bookingState: BookingState;
  paymentState: PaymentState;
  totalPaise: number;
  paidPaise: number;
  amountDueNow: number;
  amountDueLater: number;
  farmhouse: { id: string; name: string; slug: string; city: string | null; state: string | null };
  statusHistory: Array<{ id: string; toState: BookingState; reason: string | null; createdAt: string }>;
}

export interface CustomerBookingListItem {
  id: string;
  referenceCode: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  bookingState: BookingState;
  paymentState: PaymentState;
  totalPaise: number;
  paidPaise: number;
  createdAt: string;
  farmhouse: { id: string; name: string; slug: string; city: string | null; state: string | null };
}

export interface CustomerProfile {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  phoneVerifiedAt: string | null;
  createdAt: string;
}

export const webApi = {
  searchFarmhouses(params: {
    location?: string;
    check_in: string;
    check_out: string;
    guests: number;
    page?: number;
    limit?: number;
    sort?: 'recommended' | 'price_asc' | 'price_desc';
  }) {
    const qs = new URLSearchParams();
    if (params.location) qs.set('location', params.location);
    qs.set('check_in', params.check_in);
    qs.set('check_out', params.check_out);
    qs.set('guests', String(params.guests));
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.sort) qs.set('sort', params.sort);
    return fetchApi<PaginatedResult<SearchFarmhouseItem>>(`/public/search?${qs.toString()}`);
  },

  getPublicFarmhouse(slug: string) {
    return fetchApi<{ data: PublicFarmhouseDetail }>(
      `/public/farmhouses/${encodeURIComponent(slug)}`
    );
  },

  getPaymentLink(token: string) {
    return fetchApi<{ data: PaymentLinkPublicView }>(
      `/public/payment-links/${encodeURIComponent(token)}`
    );
  },

  payPaymentLink(token: string) {
    return fetchApi<{
      data: {
        orderId: string;
        amount: number;
        currency: string;
        paymentSessionId?: string;
        mode?: string;
      };
    }>(`/public/payment-links/${encodeURIComponent(token)}/pay`, { method: 'POST' });
  },

  devPayPaymentLink(token: string) {
    return fetchApi<{ data: PaymentLinkPublicView }>(
      `/public/payment-links/${encodeURIComponent(token)}/dev-pay`,
      { method: 'POST' }
    );
  },

  getPublicConfig() {
    return fetchApi<{ data: { supportPhone: string | null } }>('/public/config');
  },

  getPublicContent() {
    return fetchApi<{ data: import('@romeo/shared').WebsiteContent }>('/public/content');
  },

  getFarmhouseCalendar(farmhouseId: string, from?: string, to?: string) {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return fetchApi<{ data: FarmhouseCalendar }>(
      `/public/farmhouses/${farmhouseId}/calendar${suffix}`
    );
  },

  getQuote(params: {
    farmhouseId: string;
    check_in: string;
    check_out: string;
    guests: number;
    coupon?: string;
  }) {
    const qs = new URLSearchParams({
      check_in: params.check_in,
      check_out: params.check_out,
      guests: String(params.guests),
    });
    if (params.coupon) qs.set('coupon', params.coupon);
    return fetchApi<{
      data: {
        availability_status: string;
        unavailable_reason: string | null;
        quote: QuoteBreakdown;
      };
    }>(`/public/farmhouses/${params.farmhouseId}/quote?${qs.toString()}`);
  },

  postQuote(input: {
    farmhouseId: string;
    checkIn: string;
    checkOut: string;
    guests: number;
    couponCode?: string;
    addOnIds?: string[];
    bookingKind?: BookingKind;
    slotUsages?: SlotUsageInput[];
  }) {
    return fetchApi<{
      data: {
        availability_status: string;
        unavailable_reason: string | null;
        quote: QuoteBreakdown;
      };
    }>(`/public/farmhouses/${input.farmhouseId}/quote`, {
      method: 'POST',
      body: JSON.stringify({
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        guests: input.guests,
        couponCode: input.couponCode,
        addOnIds: input.addOnIds ?? [],
        bookingKind: input.bookingKind ?? 'OVERNIGHT',
        slotUsages: input.slotUsages ?? [],
      }),
    });
  },

  submitSupportTicket(input: {
    category: string;
    subject: string;
    message: string;
    reporterName?: string;
    reporterPhone?: string;
    reporterEmail?: string;
  }) {
    return fetchApi<{ data: { id: string; referenceCode: string; status: string } }>(
      '/public/support/tickets',
      { method: 'POST', body: JSON.stringify(input) }
    );
  },

  requestOtp(input: OtpRequestInput) {
    return fetchApi<{ data: { expiresInSeconds: number; resendCooldownSeconds: number } }>(
      '/auth/otp/request',
      { method: 'POST', body: JSON.stringify(input) }
    );
  },

  verifyOtp(input: OtpVerifyInput) {
    return fetchApi<{
      data: {
        accessToken: string;
        refreshToken: string;
        user: { id: string; phone: string | null; fullName: string };
      };
    }>('/auth/otp/verify', { method: 'POST', body: JSON.stringify(input) });
  },

  createHold(input: CreateHoldV2Input, token: string) {
    return fetchApi<{ data: { id: string; expiresAt: string; quoteSnapshot: QuoteBreakdown } }>(
      '/customer/holds',
      { method: 'POST', body: JSON.stringify(input) },
      token
    );
  },

  checkout(input: CheckoutInput, token: string) {
    return fetchApi<{ data: CheckoutApiResult }>(
      '/customer/checkout',
      { method: 'POST', body: JSON.stringify(input) },
      token
    );
  },

  getBookingStatus(referenceCode: string, token: string) {
    return fetchApi<{ data: BookingStatusApiResult }>(
      `/customer/bookings/${encodeURIComponent(referenceCode)}/status`,
      {},
      token
    );
  },

  listCustomerBookings(
    token: string,
    params?: { bookingState?: BookingState; paymentState?: PaymentState; page?: number; limit?: number }
  ) {
    const qs = new URLSearchParams();
    if (params?.bookingState) qs.set('bookingState', params.bookingState);
    if (params?.paymentState) qs.set('paymentState', params.paymentState);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString();
    return fetchApi<PaginatedResult<CustomerBookingListItem>>(
      `/customer/bookings${suffix ? `?${suffix}` : ''}`,
      {},
      token
    );
  },

  getCustomerProfile(token: string) {
    return fetchApi<{ data: CustomerProfile }>('/customer/profile', {}, token);
  },

  updateCustomerProfile(input: { fullName?: string; city?: string | null }, token: string) {
    return fetchApi<{ data: CustomerProfile }>(
      '/customer/profile',
      { method: 'PATCH', body: JSON.stringify(input) },
      token
    );
  },

  getBookingById(bookingId: string, token: string) {
    return fetchApi<{ data: CustomerBookingDetail }>(
      `/customer/bookings/${encodeURIComponent(bookingId)}`,
      {},
      token
    );
  },

  cancelBooking(bookingId: string, input: CancelBookingInput, token: string) {
    return fetchApi<{ data: { feePaise: number; refundablePaise: number } }>(
      `/customer/bookings/${encodeURIComponent(bookingId)}/cancel`,
      { method: 'POST', body: JSON.stringify(input) },
      token
    );
  },
};
