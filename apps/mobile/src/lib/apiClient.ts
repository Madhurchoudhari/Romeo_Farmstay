import { Platform } from 'react-native';
import type {
  AdminApproveBookingInput,
  AdminCancelBookingInput,
  AdminLoginInput,
  AdminRejectBookingInput,
  BookingState,
  ChangePasswordInput,
  CreateDateBlockInput,
  CreateManualBookingInput,
  CreatePriceRuleInput,
  InitiateRefundInput,
  OfflinePaymentInput,
  PaginatedResult,
  PaymentState,
  RegisterDeviceTokenInput,
  RoleName,
  UnregisterDeviceTokenInput,
  UpdateOwnFarmhouseInput,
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

export interface MobileDayUseSlot {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  pricePaise: number;
  isActive: boolean;
  sortOrder: number;
}

export interface MobileCustomer {
  id: string;
  fullName: string;
  displayName?: string | null;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  customerProfile: { city: string | null; isBlocked: boolean } | null;
  bookingCount: number;
}

export interface MobilePendingSettlement {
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

export interface MobileSettledItem {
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

export interface MobileCustomerBooking {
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
  isManual: boolean;
  createdAt: string;
  customer: { id: string; fullName: string; phone: string | null; email: string | null };
  farmhouse: { id: string; name: string; slug: string };
}

export interface MobileSettlementData {
  commissionPercent: number;
  pending: MobilePendingSettlement[];
  settled: MobileSettledItem[];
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

export interface MobileStaffMember {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  roles: Array<{ id: string; name: string; isCustom: boolean }>;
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

export interface MobileChatContact {
  id: string;
  fullName: string;
  email: string | null;
  farmhouses: string[];
}

export interface MobileChatConversation {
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

export interface MobileChatMessage {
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

export function getMobileAccessToken(): string | null {
  return tokenProvider.getAccessToken();
}

export function getMobileApiOrigin(): string {
  return API_BASE.replace(/\/api\/v1.*$/, '');
}

export function mobileFileUrl(url: string): string {
  if (url.startsWith('http')) return url;
  return `${getMobileApiOrigin()}${url}`;
}

const EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
  webp: 'image/webp', heic: 'image/heic',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp',
  pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip', txt: 'text/plain', csv: 'text/csv',
};

function mimeFromName(name: string): string | undefined {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_MIME[ext];
}

function extFromMime(mime: string): string {
  if (mime.startsWith('image/')) return mime.includes('png') ? '.png' : '.jpg';
  if (mime.startsWith('video/')) return mime.includes('quicktime') ? '.mov' : '.mp4';
  if (mime === 'application/pdf') return '.pdf';
  if (mime.includes('wordprocessingml')) return '.docx';
  if (mime === 'application/zip') return '.zip';
  return '.bin';
}

export async function uploadMobileChatFile(asset: {
  uri: string;
  name?: string;
  mimeType?: string;
}): Promise<{ url: string; type: 'image' | 'video' | 'file'; name: string }> {
  const token = tokenProvider.getAccessToken();
  let filename = asset.name ?? 'file';
  let mime = asset.mimeType ?? mimeFromName(filename);
  if (!mime || mime === 'application/octet-stream') {
    mime = undefined;
  }
  if (!filename.includes('.')) {
    filename += extFromMime(mime ?? 'application/octet-stream');
    mime = mime ?? mimeFromName(filename);
  }
  const form = new FormData();
  // RN FormData file part
  form.append('file', {
    uri: asset.uri,
    name: filename,
    type: mime ?? 'application/octet-stream',
  } as unknown as Blob);
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}/admin/chat/upload`, {
    method: 'POST',
    headers,
    body: form,
  });
  const payload = (await res.json().catch(() => null)) as
    | { data?: { url: string; type: 'image' | 'video' | 'file'; name: string }; error?: { message?: string } }
    | null;
  if (!res.ok || !payload?.data) {
    throw new MobileApiError(res.status, payload?.error?.message ?? 'Upload failed');
  }
  return payload.data;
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
  getFarmhouseDetail(id: string) {
    return requestJson<{
      data: MobileFarmhouse & {
        description: string | null;
        addressLine1: string | null;
        checkInTime: string;
        checkOutTime: string;
        maxGuests: number;
        bookingMode: string;
        minNights: number;
        maxNights: number;
      };
    }>(`/admin/farmhouses/${id}`);
  },
  updateFarmhouse(id: string, input: UpdateOwnFarmhouseInput) {
    return requestJson<{ data: MobileFarmhouse }>(`/admin/farmhouses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  listPriceRules(farmhouseId: string) {
    return requestJson<{
      data: Array<{
        id: string;
        name: string;
        ruleType: string;
        amountPaise: number;
        priority: number;
        isActive: boolean;
      }>;
    }>(`/admin/farmhouses/${farmhouseId}/price-rules`);
  },
  createPriceRule(farmhouseId: string, input: CreatePriceRuleInput) {
    return requestJson<{ data: { id: string } }>(`/admin/farmhouses/${farmhouseId}/price-rules`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  deletePriceRule(farmhouseId: string, ruleId: string) {
    return requestJson<{ data: { deleted: boolean } }>(
      `/admin/farmhouses/${farmhouseId}/price-rules/${ruleId}`,
      { method: 'DELETE' }
    );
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
  markNotificationRead(id: string) {
    return requestJson<{ data: { read: boolean } }>(`/admin/notifications/${id}/read`, {
      method: 'POST',
    });
  },
  listStaff(farmhouseId: string) {
    return requestJson<{ data: MobileStaffMember[] }>(
      `/admin/farmhouses/${farmhouseId}/staff`
    );
  },
  listDayUseSlots(farmhouseId: string) {
    return requestJson<{ data: MobileDayUseSlot[] }>(
      `/admin/farmhouses/${farmhouseId}/day-use-slots`
    );
  },
  createManualBooking(input: CreateManualBookingInput) {
    return requestJson<{ data: MobileBookingDetail }>('/admin/bookings/manual', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  listCustomers(params: { search?: string; page?: number; limit?: number } = {}) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString();
    return requestJson<{
      data: MobileCustomer[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    }>(`/admin/customers${suffix ? `?${suffix}` : ''}`);
  },
  listCustomerBookings(customerId: string) {
    return requestJson<{ data: MobileCustomerBooking[] }>(
      `/admin/customers/${customerId}/bookings`
    );
  },
  listAdminSettlements() {
    return requestJson<{ data: MobileSettlementData }>('/admin/settlements');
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
  listChatContacts() {
    return requestJson<{ data: MobileChatContact[] }>('/admin/chat/contacts');
  },
  listChatConversations() {
    return requestJson<{ data: MobileChatConversation[] }>('/admin/chat/conversations');
  },
  openChatConversation(userId: string) {
    return requestJson<{ data: { id: string; partner: MobileChatConversation['partner'] } }>(
      '/admin/chat/conversations',
      { method: 'POST', body: JSON.stringify({ userId }) }
    );
  },
  listChatMessages(conversationId: string, after?: string) {
    const qs = after ? `?after=${encodeURIComponent(after)}` : '';
    return requestJson<{ data: MobileChatMessage[] }>(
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
    return requestJson<{ data: MobileChatMessage }>(
      `/admin/chat/conversations/${conversationId}/messages`,
      { method: 'POST', body: JSON.stringify(input) }
    );
  },
};
