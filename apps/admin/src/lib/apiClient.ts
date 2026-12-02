import type {
  AdminApproveBookingInput,
  AdminCancelBookingInput,
  AdminLoginInput,
  AdminRejectBookingInput,
  AssignAdminFarmhousesInput,
  BookingMode,
  BookingState,
  CreateAdminUserInput,
  CreateDateBlockInput,
  CreateFarmhouseInput,
  CreatePriceRuleInput,
  InitiateRefundInput,
  OfflinePaymentInput,
  PaginatedResult,
  PaymentState,
  QuoteBreakdown,
  RoleName,
  UpdateAdminStatusInput,
  UpdateFarmhouseBookingSettingsInput,
  UpdateFarmhouseInput,
  UpdateOwnFarmhouseInput,
  UpdatePriceRuleInput,
} from '@romeo/shared';

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  roles: RoleName[];
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: AuthUser;
}

export interface FarmhouseRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  addressLine1: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  timezone: string;
  bookingMode: BookingMode;
  maxGuests: number;
  baseGuests: number | null;
  bedrooms: number;
  bathrooms: number;
  checkInTime: string;
  checkOutTime: string;
  minNights: number;
  maxNights: number;
  bookingHorizonDays: number;
  allowExtraGuests: boolean;
  extraGuestLimit: number;
  extraGuestChargePaise: number;
  isActive: boolean;
  isPublished: boolean;
}

export interface BookingListItem {
  id: string;
  referenceCode: string;
  farmhouseId: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  bookingState: BookingState;
  paymentState: PaymentState;
  bookingMode: BookingMode;
  totalPaise: number;
  paidPaise: number;
  amountDueNow: number;
  amountDueLater: number;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  createdAt: string;
  farmhouse: { id: string; name: string; slug: string };
  customer: { id: string; fullName: string; phone: string | null; email: string | null };
}

export interface BookingDetail extends BookingListItem {
  priceSnapshot: QuoteBreakdown | Record<string, unknown>;
  policySnapshot: Record<string, unknown>;
  expiresAt: string | null;
  cancellationReason: string | null;
  cancellationFeePaise: number | null;
  statusHistory: Array<{
    id: string;
    fromState: BookingState | null;
    toState: BookingState;
    reason: string | null;
    createdAt: string;
  }>;
}

export interface CalendarData {
  bookings: Array<{
    id: string;
    referenceCode: string;
    checkIn: string;
    checkOut: string;
    guestCount: number;
    bookingState: BookingState;
    paymentState: PaymentState;
  }>;
  holds: Array<{
    id: string;
    checkIn: string;
    checkOut: string;
    guestCount: number;
    expiresAt: string;
  }>;
  blocks: Array<{
    id: string;
    checkIn: string;
    checkOut: string;
    reason: string | null;
  }>;
}

export interface PriceRuleRecord {
  id: string;
  farmhouseId: string;
  name: string;
  ruleType: string;
  amountPaise: number;
  daysOfWeek: number[];
  startDate: string | null;
  endDate: string | null;
  minNights: number | null;
  priority: number;
  isActive: boolean;
}

export interface FarmhouseBookingSettings {
  id: string;
  minNights: number;
  maxNights: number;
  bookingHorizonDays: number;
  maxGuests: number;
  baseGuests: number | null;
  allowExtraGuests: boolean;
  extraGuestLimit: number;
  extraGuestChargePaise: number;
  advancePolicy: { type: 'PERCENTAGE' | 'FIXED'; value: number };
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly fieldErrors?: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

const API_BASE: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';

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

export function configureApiAuth(provider: TokenProvider): void {
  tokenProvider = provider;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  const token = tokenProvider.getAccessToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    const newAccessToken = await tokenProvider.refreshSession();
    if (newAccessToken) {
      return requestJson<T>(path, options, false);
    }
    tokenProvider.onUnauthorized();
    throw new ApiClientError(401, 'Your session has expired. Please sign in again.');
  }

  const payload = (await res.json().catch(() => null)) as
    | { error?: { message?: string; details?: Record<string, string[]> }; data?: unknown }
    | null;

  if (!res.ok) {
    const message = payload?.error?.message ?? 'Request failed. Please try again.';
    throw new ApiClientError(res.status, message, payload?.error?.details);
  }

  return payload as T;
}

export const api = {
  // Auth
  loginAdmin(input: AdminLoginInput) {
    return requestJson<{ data: AuthSessionResponse }>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  refresh(refreshToken: string) {
    return requestJson<{ data: AuthSessionResponse }>(
      '/auth/refresh',
      {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      },
      false
    );
  },
  logout(allSessions = false) {
    return requestJson<{ data: { revoked: boolean } }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ allSessions }),
    });
  },

  // Farmhouse Admin
  getMyFarmhouses() {
    return requestJson<{ data: FarmhouseRecord[] }>('/admin/farmhouses');
  },
  getMyFarmhouse(id: string) {
    return requestJson<{ data: FarmhouseRecord }>(`/admin/farmhouses/${id}`);
  },
  updateMyFarmhouse(id: string, input: UpdateOwnFarmhouseInput) {
    return requestJson<{ data: FarmhouseRecord }>(`/admin/farmhouses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  getMyFarmhouseMedia(id: string) {
    return requestJson<{
      data: Array<{ id: string; url: string; mediaType: string; caption: string | null }>;
    }>(`/admin/farmhouses/${id}/media`);
  },
  listAdminBookings(params: Record<string, string | number | undefined>) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return requestJson<PaginatedResult<BookingListItem>>(`/admin/bookings?${qs.toString()}`);
  },
  getAdminBooking(id: string) {
    return requestJson<{ data: BookingDetail }>(`/admin/bookings/${id}`);
  },
  approveBooking(id: string, input: AdminApproveBookingInput) {
    return requestJson<{ data: { booking: BookingDetail } }>(`/admin/bookings/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  rejectBooking(id: string, input: AdminRejectBookingInput) {
    return requestJson<{ data: BookingDetail }>(`/admin/bookings/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  cancelBookingByAdmin(id: string, input: AdminCancelBookingInput) {
    return requestJson<{ data: { booking: BookingDetail } }>(`/admin/bookings/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  checkInBooking(id: string) {
    return requestJson<{ data: BookingDetail }>(`/admin/bookings/${id}/check-in`, {
      method: 'POST',
    });
  },
  checkOutBooking(id: string) {
    return requestJson<{ data: BookingDetail }>(`/admin/bookings/${id}/check-out`, {
      method: 'POST',
    });
  },
  recordOfflinePayment(id: string, input: OfflinePaymentInput) {
    return requestJson<{ data: { booking: BookingDetail } }>(
      `/admin/bookings/${id}/offline-payment`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  requestRefundByAdmin(id: string, input: InitiateRefundInput) {
    return requestJson<{ data: { id: string; status: string } }>(
      `/admin/bookings/${id}/refund-request`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  // Calendar & Pricing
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
  listPriceRules(farmhouseId: string) {
    return requestJson<{ data: PriceRuleRecord[] }>(`/admin/farmhouses/${farmhouseId}/price-rules`);
  },
  createPriceRule(farmhouseId: string, input: CreatePriceRuleInput) {
    return requestJson<{ data: PriceRuleRecord }>(`/admin/farmhouses/${farmhouseId}/price-rules`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updatePriceRule(farmhouseId: string, ruleId: string, input: UpdatePriceRuleInput) {
    return requestJson<{ data: PriceRuleRecord }>(
      `/admin/farmhouses/${farmhouseId}/price-rules/${ruleId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },
  deletePriceRule(farmhouseId: string, ruleId: string) {
    return requestJson<{ data: { deleted: boolean } }>(
      `/admin/farmhouses/${farmhouseId}/price-rules/${ruleId}`,
      { method: 'DELETE' }
    );
  },
  getBookingSettings(farmhouseId: string) {
    return requestJson<{ data: FarmhouseBookingSettings }>(
      `/admin/farmhouses/${farmhouseId}/booking-settings`
    );
  },
  updateBookingSettings(farmhouseId: string, input: UpdateFarmhouseBookingSettingsInput) {
    return requestJson<{ data: FarmhouseBookingSettings }>(
      `/admin/farmhouses/${farmhouseId}/booking-settings`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },
  getQuotePreview(farmhouseId: string, checkIn: string, checkOut: string, guests: number) {
    return requestJson<{
      data: {
        availability_status: string;
        unavailable_reason: string | null;
        quote: QuoteBreakdown;
      };
    }>(
      `/public/farmhouses/${farmhouseId}/quote?check_in=${checkIn}&check_out=${checkOut}&guests=${guests}`
    );
  },

  // Super Admin
  listAllFarmhouses(params: Record<string, string | number | undefined>) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return requestJson<PaginatedResult<FarmhouseRecord>>(
      `/superadmin/farmhouses?${qs.toString()}`
    );
  },
  createFarmhouse(input: CreateFarmhouseInput) {
    return requestJson<{ data: FarmhouseRecord }>('/superadmin/farmhouses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateFarmhouse(id: string, input: UpdateFarmhouseInput) {
    return requestJson<{ data: FarmhouseRecord }>(`/superadmin/farmhouses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  deactivateFarmhouse(id: string) {
    return requestJson<{ data: FarmhouseRecord }>(`/superadmin/farmhouses/${id}/deactivate`, {
      method: 'POST',
    });
  },
  createAdminUser(input: CreateAdminUserInput) {
    return requestJson<{
      data: { id: string; email: string; fullName: string; isActive: boolean };
    }>('/superadmin/admins', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  assignAdminFarmhouses(adminId: string, input: AssignAdminFarmhousesInput) {
    return requestJson<{ data: Array<{ farmhouseId: string; isActive: boolean }> }>(
      `/superadmin/admins/${adminId}/farmhouses`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  updateAdminStatus(adminId: string, input: UpdateAdminStatusInput) {
    return requestJson<{ data: { id: string; isActive: boolean } }>(
      `/superadmin/admins/${adminId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },
  initiateSuperAdminRefund(bookingId: string, input: InitiateRefundInput) {
    return requestJson<{ data: { id: string; status: string } }>(
      `/superadmin/bookings/${bookingId}/refund`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
};
