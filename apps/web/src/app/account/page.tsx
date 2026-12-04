'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookingState } from '@romeo/shared';
import { useToast } from '@/components/Providers';
import {
  WebApiError,
  webApi,
  type CustomerBookingDetail,
  type CustomerBookingListItem,
} from '@/lib/apiClient';
import { formatDateRange, formatInrFromPaise } from '@/lib/format';
import { clearCustomerToken, loadCustomerToken, saveCustomerToken } from '@/lib/storage';

export default function AccountPage() {
  const { showSuccess, showError } = useToast();
  const [token, setToken] = useState<string | null>(() => loadCustomerToken());
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [booking, setBooking] = useState<CustomerBookingDetail | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busy, setBusy] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['customer-profile', token],
    queryFn: () => webApi.getCustomerProfile(token ?? '').then((r) => r.data),
    enabled: Boolean(token),
  });

  const bookingsQuery = useQuery({
    queryKey: ['customer-bookings', token],
    queryFn: () => webApi.listCustomerBookings(token ?? '', { limit: 50 }),
    enabled: Boolean(token),
  });

  const openBooking = async (item: CustomerBookingListItem) => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await webApi.getBookingById(item.id, token);
      setBooking(res.data);
    } catch (err) {
      showError(err instanceof WebApiError ? err.message : 'Booking not found.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async () => {
    setBusy(true);
    try {
      await webApi.requestOtp({ phone: phone.trim() });
      setOtpSent(true);
      showSuccess('OTP sent to your mobile.');
    } catch (err) {
      showError(err instanceof WebApiError ? err.message : 'Unable to send OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setBusy(true);
    try {
      const res = await webApi.verifyOtp({ phone: phone.trim(), otp: otp.trim() });
      saveCustomerToken(res.data.accessToken);
      setToken(res.data.accessToken);
      showSuccess('Signed in.');
    } catch (err) {
      showError(err instanceof WebApiError ? err.message : 'Invalid OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!token || !booking) return;
    setBusy(true);
    try {
      const res = await webApi.cancelBooking(
        booking.id,
        { reason: cancelReason.trim() || 'Cancelled by guest' },
        token
      );
      showSuccess(
        `Booking cancelled. Refundable amount: ${formatInrFromPaise(res.data.refundablePaise)}`
      );
      const refreshed = await webApi.getBookingById(booking.id, token);
      setBooking(refreshed.data);
      void bookingsQuery.refetch();
    } catch (err) {
      showError(err instanceof WebApiError ? err.message : 'Cancellation failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-lg border border-border bg-surface p-6 shadow-sm space-y-4">
          <h1 className="font-serif text-2xl font-bold text-primary">My Bookings</h1>
          <p className="text-sm text-ink-muted">
            Sign in with your mobile number via 6-digit OTP to view or cancel a booking.
          </p>

          <div>
            <label htmlFor="acc-phone" className="mb-1 block text-xs font-semibold text-ink-muted">
              Mobile Number
            </label>
            <input
              id="acc-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919811111111"
              className="w-full rounded-md border border-border px-3 py-2 text-sm"
            />
          </div>

          {!otpSent ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRequestOtp()}
              className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
            >
              Send OTP
            </button>
          ) : (
            <div className="space-y-3">
              <input
                aria-label="OTP code"
                type="text"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="6-digit OTP"
                className="w-full rounded-md border border-border px-3 py-2 text-sm tracking-widest"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleVerifyOtp()}
                className="w-full rounded-md bg-terracotta px-4 py-2.5 text-sm font-semibold text-white"
              >
                Verify &amp; Sign in
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-2xl font-bold text-ink">My Bookings</h1>
        <button
          type="button"
          onClick={() => {
            clearCustomerToken();
            setToken(null);
            setBooking(null);
          }}
          className="text-xs font-semibold text-primary underline"
        >
          Sign out
        </button>
      </div>

      {profileQuery.data && (
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <p className="font-semibold text-ink">{profileQuery.data.fullName}</p>
          <p className="text-ink-muted">
            {profileQuery.data.phone ?? profileQuery.data.email ?? ''}
            {profileQuery.data.city ? ` · ${profileQuery.data.city}` : ''}
          </p>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="font-serif text-lg font-semibold text-ink">Your bookings</h2>
        {bookingsQuery.isLoading ? (
          <div className="h-20 animate-pulse rounded-lg bg-stone-200/80" />
        ) : bookingsQuery.isError ? (
          <p className="text-sm text-rose-700">Unable to load bookings.</p>
        ) : (bookingsQuery.data?.data.length ?? 0) === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-4 text-sm text-ink-muted">
            No bookings yet.
          </p>
        ) : (
          bookingsQuery.data?.data.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={busy}
              onClick={() => void openBooking(item)}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4 text-left transition-shadow hover:shadow-sm"
            >
              <div>
                <p className="font-semibold text-ink">{item.farmhouse.name}</p>
                <p className="text-xs text-ink-muted">
                  {item.referenceCode} · {formatDateRange(item.checkIn, item.checkOut)} ·{' '}
                  {item.guestCount} guests
                </p>
              </div>
              <div className="text-right">
                <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-semibold text-primary">
                  {item.bookingState}
                </span>
                <p className="mt-1 text-sm font-bold text-primary">
                  {formatInrFromPaise(item.totalPaise)}
                </p>
              </div>
            </button>
          ))
        )}
      </div>

      {booking && (
        <div className="rounded-lg border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl font-bold text-ink">{booking.farmhouse.name}</h2>
              <p className="text-xs text-ink-muted">
                Ref: {booking.referenceCode} · {formatDateRange(booking.checkIn, booking.checkOut)}
              </p>
            </div>
            <span className="rounded-full bg-cream px-3 py-1 text-xs font-semibold text-primary">
              {booking.bookingState}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-xs text-ink-muted">Total</span>
              <p className="font-bold">{formatInrFromPaise(booking.totalPaise)}</p>
            </div>
            <div>
              <span className="text-xs text-ink-muted">Paid</span>
              <p className="font-bold text-emerald-800">{formatInrFromPaise(booking.paidPaise)}</p>
            </div>
          </div>

          {(booking.bookingState === BookingState.CONFIRMED ||
            booking.bookingState === BookingState.REQUESTED) && (
            <div className="border-t border-border pt-4 space-y-2">
              <input
                aria-label="Cancellation reason"
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation (optional)"
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancelBooking()}
                className="rounded-md bg-rose-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Cancel Booking
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
