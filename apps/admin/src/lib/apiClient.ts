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
  CreateCouponInput,
  CreateDayUseSlotInput,
  CreateManualBookingInput,
  DeleteAdminUserInput,
  UpdateAdminUserInput,
  UpdateCouponInput,
  UpdateDayUseSlotInput,
  UpdateAdminStatusInput,
  UpdateFarmhouseBookingSettingsInput,
  UpdateFarmhousePolicyInput,
  UpdateFarmhouseInput,
  UpdateOwnFarmhouseInput,
  UpdatePriceRuleInput,
  CreateStaffMemberInput,
  CreateStaffRoleInput,
  SettleBookingInput,
  UpdateStaffMemberInput,
  UpdateStaffRoleInput,
  CreatePaymentLinkInput,
  ListPaymentLinksQuery,
} from '@romeo/shared';

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  roles: string[];
  permissions: string[];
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
  latitude: number | null;
  longitude: number | null;
  contactPhone: string | null;
  contactEmail: string | null;
  timezone: string;
  bookingMode: BookingMode;
  maxGuests: number;
  baseGuests: number | null;
  bedrooms: number;
  bathrooms: number;
  beds: number;
  propertyType: string | null;
  highlights: string[] | null;
  foodInfo: unknown;
  hostInfo: unknown;
  locationInfo: unknown;
  bestFor: string[] | null;
  seasonalTag: string | null;
  faqs: unknown;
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
  /** Effective settlement commission % (per-farmhouse override or global default). */
  commissionPercent?: number;
  /** Per-farmhouse override; null/undefined = use global default. */
  commissionPercentOverride?: number | null;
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
  isManual?: boolean;
}

export interface PaymentLinkRecord {
  id: string;
  token: string;
  farmhouseId: string;
  bookingId: string | null;
  amountPaise: number;
  currency: string;
  note: string | null;
  guestName: string | null;
  guestPhone: string | null;
  status: 'ACTIVE' | 'PAID' | 'CANCELLED' | 'EXPIRED';
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  farmhouse: { name: string; slug: string };
  booking: { referenceCode: string } | null;
  creator?: { fullName: string } | null;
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
  slotUsages?: Array<{
    id: string;
    usageDate: string;
    slot: { id: string; name: string; startTime: string; endTime: string };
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

export interface DayUseSlotRecord {
  id: string;
  farmhouseId: string;
  name: string;
  startTime: string;
  endTime: string;
  pricePaise: number;
  isActive: boolean;
  sortOrder: number;
}

export interface CouponRecord {
  id: string;
  code: string;
  farmhouseId: string | null;
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: number;
  maxDiscountPaise: number | null;
  minBookingPaise: number | null;
  usageLimit: number | null;
  usedCount: number;
  validFrom: string | null;
  validUntil: string | null;
  isActive: boolean;
  createdAt: string;
  farmhouse?: { id: string; name: string; slug: string } | null;
}

export interface StaffRoleRecord {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  memberCount: number;
  createdAt: string;
}

export interface StaffMemberRecord {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  roles: Array<{ id: string; name: string; isCustom: boolean }>;
}

export interface PendingSettlementItem {
  bookingId: string;
  referenceCode: string;
  customerName: string | null;
  farmhouseId: string;
  farmhouseName: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  bookingState: string;
  grossPaise: number;
  commissionPaise: number;
  netPaise: number;
  commissionPercent: number;
  status: 'PENDING';
}

export interface SettledItem {
  settlementId: string;
  bookingId: string;
  referenceCode: string;
  customerName: string | null;
  farmhouseId: string;
  farmhouseName: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  bookingState: string;
  grossPaise: number;
  commissionPaise: number;
  netPaise: number;
  commissionPercent: number | null;
  method: string | null;
  reference: string | null;
  notes: string | null;
  settledAt: string;
  status: 'SETTLED';
}

export interface SettlementListData {
  commissionPercent: number;
  pending: PendingSettlementItem[];
  settled: SettledItem[];
  summary: {
    pendingCount: number;
    settledCount: number;
    pendingGrossPaise: number;
    pendingCommissionPaise: number;
    pendingNetPaise: number;
    settledGrossPaise: number;
    settledCommissionPaise: number;
    settledNetPaise: number;
    totalGrossPaise: number;
    totalCommissionPaise: number;
    totalNetPaise: number;
  };
}

export interface CouponUsage {
  couponId: string;
  code: string;
  usedCount: number;
  usageLimit: number | null;
  bookingsWithCoupon: number;
  bookingValuePaise: number;
}

export interface SuperAdminDashboard {
  farmhouses: { total: number; active: number; published: number };
  bookings: {
    total: number;
    byState: Record<string, number>;
    upcomingArrivalsNext30Days: number;
    confirmedArrivalsNext30Days: number;
  };
  revenuePaise: number;
  pending: { bookingRequests: number; refunds: number };
  recentBookings: BookingListItem[];
}

export interface PlatformCustomer {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  customerProfile: { city: string | null; isBlocked: boolean } | null;
  bookingCount?: number;
  _count?: { bookings: number };
  stats?: {
    stays: number;
    paidPaise: number;
    farmhouseNames: string[];
  };
}

export interface TransactionRecord {
  id: string;
  bookingId: string | null;
  gatewayPaymentId: string;
  amountPaise: number;
  currency: string;
  method: string | null;
  status: PaymentState;
  isOffline: boolean;
  createdAt: string;
  booking: {
    id: string;
    referenceCode: string;
    farmhouse: { id: string; name: string; slug: string };
  } | null;
}

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  createdAt: string;
  actor: { id: string; fullName: string; email: string | null } | null;
}

export interface GlobalSetting {
  id: string;
  key: string;
  value: unknown;
  description: string | null;
  updatedAt: string;
}

export interface AdminCustomer {
  id: string;
  fullName: string;
  displayName?: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  customerProfile: { city: string | null; isBlocked: boolean } | null;
  bookingCount: number;
}

export interface AdminUserRecord {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  farmhouses: Array<{ id: string; name: string; slug: string }>;
  assignments?: Array<{
    id: string;
    farmhouseId: string;
    isActive: boolean;
    createdAt: string;
    farmhouse: { id: string; name: string; slug: string };
  }>;
}

export interface SupportTicketRecord {
  id: string;
  referenceCode: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  farmhouse: { id: string; name: string } | null;
  reporter: { id: string; fullName: string; email: string | null; phone: string | null } | null;
  reporterName: string | null;
  reporterPhone: string | null;
  reporterEmail: string | null;
}

export interface ErrorLogRecord {
  id: string;
  correlationId: string | null;
  method: string | null;
  path: string | null;
  statusCode: number | null;
  message: string;
  createdAt: string;
}

export interface CustomerBookingRecord {
  id: string;
  referenceCode: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  bookingState: string;
  paymentState: string;
  totalPaise: number;
  paidPaise: number;
  createdAt: string;
  farmhouse: { id: string; name: string; slug: string; city: string | null };
}

export interface AdminReportsSummary {
  farmhouses: Array<{ id: string; name: string; slug: string }>;
  bookingsByState: Record<string, number>;
  totalBookings: number;
  revenuePaise: number;
  period: { from: string | null; to: string | null };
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

export interface ChatContact {
  id: string;
  fullName: string;
  email: string | null;
  farmhouses: string[];
}

export interface ChatConversation {
  id: string;
  partner: { id: string; fullName: string; farmhouses: string[] };
  lastMessage: {
    id: string;
    preview: string;
    attachmentType: string | null;
    senderId: string;
    createdAt: string;
  } | null;
  lastMessageAt: string | null;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  body: string | null;
  attachmentUrl: string | null;
  attachmentType: 'image' | 'video' | 'file' | null;
  attachmentName: string | null;
  createdAt: string;
}

export function getApiAccessToken(): string | null {
  return tokenProvider.getAccessToken();
}

export function getApiBaseUrl(): string {
  if (API_BASE.startsWith('http')) return API_BASE.replace(/\/api\/v1.*$/, '');
  return window.location.origin;
}

export function attachmentFileUrl(url: string): string {
  if (url.startsWith('http')) return url;
  const base = API_BASE.startsWith('http') ? API_BASE.replace(/\/api\/v1.*$/, '') : window.location.origin;
  return `${base}${url}`;
}

export async function uploadChatFile(file: File): Promise<{
  url: string;
  type: 'image' | 'video' | 'file';
  name: string;
}> {
  const token = tokenProvider.getAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE}/admin/chat/upload`, {
    method: 'POST',
    headers,
    body: form,
  });
  const payload = (await res.json().catch(() => null)) as
    | { data?: { url: string; type: 'image' | 'video' | 'file'; name: string }; error?: { message?: string } }
    | null;
  if (!res.ok || !payload?.data) {
    throw new ApiClientError(res.status, payload?.error?.message ?? 'Upload failed');
  }
  return payload.data;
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
  listAmenities() {
    return requestJson<{
      data: Array<{ id: string; name: string; slug: string; category: string | null; icon: string | null }>;
    }>('/admin/amenities');
  },
  getFarmhouseAmenityIds(id: string) {
    return requestJson<{ data: { amenityIds: string[] } }>(`/admin/farmhouses/${id}/amenities`);
  },
  setFarmhouseAmenities(id: string, amenityIds: string[]) {
    return requestJson<{ data: { amenityIds: string[] } }>(`/admin/farmhouses/${id}/amenities`, {
      method: 'PUT',
      body: JSON.stringify({ amenityIds }),
    });
  },
  getFarmhousePolicy(id: string) {
    return requestJson<{
      data: {
        id: string;
        version: number;
        houseRules: unknown;
        cancellationRules: Record<string, unknown> | null;
      } | null;
    }>(`/admin/farmhouses/${id}/policy`);
  },
  updateFarmhousePolicy(id: string, input: UpdateFarmhousePolicyInput) {
    return requestJson(`/admin/farmhouses/${id}/policy`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  // Farmhouse staff & custom roles
  listStaffRoles(farmhouseId: string) {
    return requestJson<{ data: StaffRoleRecord[] }>(`/admin/farmhouses/${farmhouseId}/roles`);
  },
  createStaffRole(farmhouseId: string, input: CreateStaffRoleInput) {
    return requestJson<{ data: StaffRoleRecord }>(`/admin/farmhouses/${farmhouseId}/roles`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateStaffRole(farmhouseId: string, roleId: string, input: UpdateStaffRoleInput) {
    return requestJson<{ data: StaffRoleRecord }>(
      `/admin/farmhouses/${farmhouseId}/roles/${roleId}`,
      { method: 'PUT', body: JSON.stringify(input) }
    );
  },
  deleteStaffRole(farmhouseId: string, roleId: string) {
    return requestJson<{ data: { deleted: boolean } }>(
      `/admin/farmhouses/${farmhouseId}/roles/${roleId}`,
      { method: 'DELETE' }
    );
  },
  listStaff(farmhouseId: string) {
    return requestJson<{ data: StaffMemberRecord[] }>(`/admin/farmhouses/${farmhouseId}/staff`);
  },
  createStaffMember(farmhouseId: string, input: CreateStaffMemberInput) {
    return requestJson<{ data: StaffMemberRecord }>(`/admin/farmhouses/${farmhouseId}/staff`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateStaffMember(farmhouseId: string, userId: string, input: UpdateStaffMemberInput) {
    return requestJson<{ data: StaffMemberRecord }>(
      `/admin/farmhouses/${farmhouseId}/staff/${userId}`,
      { method: 'PUT', body: JSON.stringify(input) }
    );
  },
  removeStaffMember(farmhouseId: string, userId: string) {
    return requestJson<{ data: { removed: boolean } }>(
      `/admin/farmhouses/${farmhouseId}/staff/${userId}`,
      { method: 'DELETE' }
    );
  },

  // Settlements
  listAdminSettlements(params: Record<string, string | number | undefined>) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return requestJson<{ data: SettlementListData }>(`/admin/settlements?${qs.toString()}`);
  },
  listSuperadminSettlements(params: Record<string, string | number | undefined>) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return requestJson<{ data: SettlementListData }>(`/superadmin/settlements?${qs.toString()}`);
  },
  settleBooking(bookingId: string, input: SettleBookingInput) {
    return requestJson<{ data: unknown }>(`/superadmin/settlements/${bookingId}/settle`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  unsettleBooking(bookingId: string) {
    return requestJson<{ data: { removed: boolean } }>(`/superadmin/settlements/${bookingId}/settle`, {
      method: 'DELETE',
    });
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
  createManualBooking(input: CreateManualBookingInput) {
    return requestJson<{ data: BookingDetail }>(`/admin/bookings/manual`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  createSuperAdminManualBooking(input: CreateManualBookingInput) {
    return requestJson<{ data: BookingDetail }>(`/superadmin/bookings/manual`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getPublicQuote(input: {
    farmhouseId: string;
    checkIn?: string;
    checkOut?: string;
    guests?: number;
    bookingKind?: 'OVERNIGHT' | 'DAY_USE';
    slotUsages?: { slotId: string; date: string }[];
  }) {
    return requestJson<{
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
        addOnIds: [],
        bookingKind: input.bookingKind ?? 'OVERNIGHT',
        slotUsages: input.slotUsages ?? [],
      }),
    });
  },

  listPaymentLinks(scope: 'admin' | 'superadmin', params: Partial<ListPaymentLinksQuery> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<PaginatedResult<PaymentLinkRecord>>(
      `/${scope}/payment-links${suffix}`
    );
  },
  createPaymentLink(scope: 'admin' | 'superadmin', input: CreatePaymentLinkInput) {
    return requestJson<{ data: PaymentLinkRecord }>(`/${scope}/payment-links`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  cancelPaymentLink(scope: 'admin' | 'superadmin', id: string) {
    return requestJson<{ data: PaymentLinkRecord }>(
      `/${scope}/payment-links/${id}/cancel`,
      { method: 'POST' }
    );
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
  listDayUseSlots(farmhouseId: string) {
    return requestJson<{ data: DayUseSlotRecord[] }>(
      `/admin/farmhouses/${farmhouseId}/day-use-slots`
    );
  },
  createDayUseSlot(farmhouseId: string, input: CreateDayUseSlotInput) {
    return requestJson<{ data: DayUseSlotRecord }>(
      `/admin/farmhouses/${farmhouseId}/day-use-slots`,
      { method: 'POST', body: JSON.stringify(input) }
    );
  },
  updateDayUseSlot(farmhouseId: string, slotId: string, input: UpdateDayUseSlotInput) {
    return requestJson<{ data: DayUseSlotRecord }>(
      `/admin/farmhouses/${farmhouseId}/day-use-slots/${slotId}`,
      { method: 'PATCH', body: JSON.stringify(input) }
    );
  },
  deleteDayUseSlot(farmhouseId: string, slotId: string) {
    return requestJson<{ data: { deleted: boolean } }>(
      `/admin/farmhouses/${farmhouseId}/day-use-slots/${slotId}`,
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

  // Coupons (Farmhouse Admin)
  listCoupons(farmhouseId: string) {
    return requestJson<PaginatedResult<CouponRecord>>(
      `/admin/farmhouses/${farmhouseId}/coupons?limit=100`
    );
  },
  createCoupon(farmhouseId: string, input: CreateCouponInput) {
    return requestJson<{ data: CouponRecord }>(`/admin/farmhouses/${farmhouseId}/coupons`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateCoupon(farmhouseId: string, couponId: string, input: UpdateCouponInput) {
    return requestJson<{ data: CouponRecord }>(
      `/admin/farmhouses/${farmhouseId}/coupons/${couponId}`,
      { method: 'PATCH', body: JSON.stringify(input) }
    );
  },
  deleteCoupon(farmhouseId: string, couponId: string) {
    return requestJson<{ data: { deleted: boolean } }>(
      `/admin/farmhouses/${farmhouseId}/coupons/${couponId}`,
      { method: 'DELETE' }
    );
  },
  getCouponUsage(couponId: string) {
    return requestJson<{ data: CouponUsage }>(`/admin/coupons/${couponId}/usage`);
  },

  // Coupons (Super Admin)
  listAllCoupons(params: Record<string, string | number | undefined> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString();
    return requestJson<PaginatedResult<CouponRecord>>(
      `/superadmin/coupons${suffix ? `?${suffix}` : '?limit=100'}`
    );
  },
  createGlobalCoupon(input: CreateCouponInput) {
    return requestJson<{ data: CouponRecord }>('/superadmin/coupons', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateGlobalCoupon(couponId: string, input: UpdateCouponInput) {
    return requestJson<{ data: CouponRecord }>(`/superadmin/coupons/${couponId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  deleteGlobalCoupon(couponId: string) {
    return requestJson<{ data: { deleted: boolean } }>(`/superadmin/coupons/${couponId}`, {
      method: 'DELETE',
    });
  },

  // Farmhouse Admin insights
  listAdminCustomers(params: Record<string, string | number | undefined> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString();
    return requestJson<PaginatedResult<AdminCustomer>>(
      `/admin/customers${suffix ? `?${suffix}` : ''}`
    );
  },
  listAdminCustomerBookings(customerId: string) {
    return requestJson<{ data: CustomerBookingRecord[] }>(
      `/admin/customers/${customerId}/bookings`
    );
  },
  listAdminPayments(params: Record<string, string | number | undefined> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString();
    return requestJson<PaginatedResult<TransactionRecord>>(
      `/admin/payments${suffix ? `?${suffix}` : ''}`
    );
  },
  getAdminReportsSummary(params: Record<string, string | undefined> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    const suffix = qs.toString();
    return requestJson<{ data: AdminReportsSummary }>(
      `/admin/reports/summary${suffix ? `?${suffix}` : ''}`
    );
  },

  // Super Admin platform
  getSuperAdminDashboard() {
    return requestJson<{ data: SuperAdminDashboard }>('/superadmin/dashboard');
  },
  listSuperAdminBookings(params: Record<string, string | number | undefined>) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return requestJson<PaginatedResult<BookingListItem>>(
      `/superadmin/bookings?${qs.toString()}`
    );
  },
  listSuperAdminCustomers(params: Record<string, string | number | undefined> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString();
    return requestJson<PaginatedResult<PlatformCustomer>>(
      `/superadmin/customers${suffix ? `?${suffix}` : ''}`
    );
  },
  listSuperAdminTransactions(params: Record<string, string | number | undefined> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString();
    return requestJson<PaginatedResult<TransactionRecord>>(
      `/superadmin/transactions${suffix ? `?${suffix}` : ''}`
    );
  },
  listAuditLogs(params: Record<string, string | number | undefined> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString();
    return requestJson<PaginatedResult<AuditLogRecord>>(
      `/superadmin/audit-logs${suffix ? `?${suffix}` : ''}`
    );
  },
  listGlobalSettings() {
    return requestJson<{ data: GlobalSetting[] }>('/superadmin/settings');
  },
  updateGlobalSetting(key: string, value: unknown) {
    return requestJson<{ data: GlobalSetting }>('/superadmin/settings', {
      method: 'PUT',
      body: JSON.stringify({ key, value }),
    });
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
  setFarmhouseCommission(farmhouseId: string, percent: number | null) {
    return requestJson<{
      data: { farmhouseId: string; name: string; override: number | null; effective: number };
    }>(`/superadmin/settlements/farmhouses/${farmhouseId}/commission`, {
      method: 'PUT',
      body: JSON.stringify({ percent }),
    });
  },
  listSuperAdminAdmins(params: Record<string, string | number | undefined> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString();
    return requestJson<PaginatedResult<AdminUserRecord>>(
      `/superadmin/admins${suffix ? `?${suffix}` : ''}`
    );
  },
  createAdminUser(input: CreateAdminUserInput) {
    return requestJson<{
      data: {
        id: string;
        email: string;
        fullName: string;
        isActive: boolean;
        temporaryPassword: string | null;
      };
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
  updateAdminUser(adminId: string, input: UpdateAdminUserInput) {
    return requestJson<{ data: AdminUserRecord }>(`/superadmin/admins/${adminId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  deleteAdminUser(adminId: string, input: DeleteAdminUserInput = {}) {
    return requestJson<{ data: { id: string } }>(`/superadmin/admins/${adminId}`, {
      method: 'DELETE',
      body: JSON.stringify(input),
    });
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
  listSuperAdminCustomerBookings(customerId: string) {
    return requestJson<{ data: CustomerBookingRecord[] }>(
      `/superadmin/customers/${customerId}/bookings`
    );
  },
  listSupportTickets(params: Record<string, string | number | undefined> = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString();
    return requestJson<PaginatedResult<SupportTicketRecord>>(
      `/superadmin/support/tickets${suffix ? `?${suffix}` : ''}`
    );
  },
  updateSupportTicket(id: string, input: { status?: string; resolutionNote?: string }) {
    return requestJson<{ data: SupportTicketRecord }>(`/superadmin/support/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  listErrorLogs() {
    return requestJson<{ data: ErrorLogRecord[] }>('/superadmin/error-logs');
  },
  submitSupportTicket(input: {
    category: string;
    subject: string;
    message: string;
    farmhouseId?: string;
    reporterName?: string;
    reporterPhone?: string;
    reporterEmail?: string;
  }) {
    return requestJson<{ data: { id: string; referenceCode: string; status: string } }>(
      '/public/support/tickets',
      { method: 'POST', body: JSON.stringify(input) }
    );
  },
  listChatContacts() {
    return requestJson<{ data: ChatContact[] }>('/admin/chat/contacts');
  },
  listChatConversations() {
    return requestJson<{ data: ChatConversation[] }>('/admin/chat/conversations');
  },
  openChatConversation(userId: string) {
    return requestJson<{ data: { id: string; partner: ChatConversation['partner'] } }>(
      '/admin/chat/conversations',
      { method: 'POST', body: JSON.stringify({ userId }) }
    );
  },
  listChatMessages(conversationId: string, after?: string) {
    const qs = after ? `?after=${encodeURIComponent(after)}` : '';
    return requestJson<{ data: ChatMessage[] }>(
      `/admin/chat/conversations/${conversationId}/messages${qs}`
    );
  },
  sendChatMessage(
    conversationId: string,
    input: {
      body?: string;
      attachmentUrl?: string;
      attachmentType?: 'image' | 'video' | 'file';
      attachmentName?: string;
    }
  ) {
    return requestJson<{ data: ChatMessage }>(
      `/admin/chat/conversations/${conversationId}/messages`,
      { method: 'POST', body: JSON.stringify(input) }
    );
  },
};
