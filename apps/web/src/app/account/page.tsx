'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookingState } from '@romeo/shared';
import Link from 'next/link';
import { useToast } from '@/components/Providers';
import {
  WebApiError,
  webApi,
  type CustomerBookingDetail,
  type CustomerBookingListItem,
} from '@/lib/apiClient';
import { formatDateRange, formatInrFromPaise, getTodayIsoInTimezone } from '@/lib/format';
import { clearCustomerToken, loadCustomerToken, saveCustomerToken } from '@/lib/storage';

const STATE_STYLE: Record<string, { label: string; cls: string }> = {
  [BookingState.CONFIRMED]: { label: 'Confirmed', cls: 'bg-emerald-100 text-emerald-800' },
  [BookingState.CHECKED_IN]: { label: 'Checked In', cls: 'bg-sky-100 text-sky-800' },
  [BookingState.COMPLETED]: { label: 'Completed', cls: 'bg-stone-200 text-stone-700' },
  [BookingState.REVIEW_ELIGIBLE]: { label: 'Rate Your Stay', cls: 'bg-amber-100 text-amber-800' },
  [BookingState.REQUESTED]: { label: 'Awaiting Approval', cls: 'bg-amber-100 text-amber-800' },
  [BookingState.APPROVED]: { label: 'Approved', cls: 'bg-emerald-100 text-emerald-800' },
  [BookingState.PENDING_PAYMENT]: { label: 'Payment Pending', cls: 'bg-amber-100 text-amber-800' },
  [BookingState.HOLD]: { label: 'Hold Active', cls: 'bg-amber-100 text-amber-800' },
  [BookingState.CANCELLED]: { label: 'Cancelled', cls: 'bg-rose-100 text-rose-800' },
  [BookingState.REJECTED]: { label: 'Rejected', cls: 'bg-rose-100 text-rose-800' },
  [BookingState.EXPIRED]: { label: 'Expired', cls: 'bg-stone-200 text-stone-600' },
  [BookingState.FAILED]: { label: 'Failed', cls: 'bg-rose-100 text-rose-800' },
  [BookingState.ABANDONED]: { label: 'Abandoned', cls: 'bg-stone-200 text-stone-600' },
};

function stateChip(state: string) {
  const s = STATE_STYLE[state] ?? { label: state, cls: 'bg-stone-200 text-stone-700' };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.cls}`}>
      {s.label}
    </span>
  );
}

function Icon({ d, className = 'h-6 w-6' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  help: 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m0 4h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm18 3-10 7L2 7',
};

export default function AccountPage() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    setToken(loadCustomerToken());
  }, []);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [booking, setBooking] = useState<CustomerBookingDetail | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  // Profile editing
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCity, setEditCity] = useState('');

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

  const configQuery = useQuery({
    queryKey: ['public-config'],
    queryFn: () => webApi.getPublicConfig().then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
  const supportTel = configQuery.data?.supportPhone
    ? `tel:${configQuery.data.supportPhone.replace(/[^\d+]/g, '')}`
    : null;

  const bookings = bookingsQuery.data?.data ?? [];
  const todayIso = getTodayIsoInTimezone('Asia/Kolkata');
  const stats = useMemo(() => {
    const upcoming = bookings.filter(
      (b) =>
        b.checkOut >= todayIso &&
        [BookingState.CONFIRMED, BookingState.CHECKED_IN, BookingState.REQUESTED, BookingState.APPROVED].includes(
          b.bookingState as BookingState
        )
    );
    const completed = bookings.filter(
      (b) => b.bookingState === BookingState.COMPLETED || b.bookingState === BookingState.REVIEW_ELIGIBLE
    );
    return { total: bookings.length, upcoming: upcoming.length, completed: completed.length };
  }, [bookings, todayIso]);

  const openBooking = async (item: CustomerBookingListItem) => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await webApi.getBookingById(item.id, token);
      setBooking(res.data);
      setCancelReason('');
    } catch (err) {
      showError(err instanceof WebApiError ? err.message : 'Booking not found.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await webApi.requestOtp({ phone: phone.trim() });
      setOtpSent(true);
      showSuccess('OTP sent to your mobile.');
    } catch (err) {
      showError(err instanceof WebApiError ? err.message : 'Unable to send OTP.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const res = await webApi.verifyOtp({ phone: phone.trim(), otp: otp.trim() });
      saveCustomerToken(res.data.accessToken);
      setToken(res.data.accessToken);
      showSuccess('Welcome back!');
    } catch (err) {
      showError(err instanceof WebApiError ? err.message : 'Invalid OTP.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!token) return;
    setBusy(true);
    try {
      await webApi.updateCustomerProfile(
        { fullName: editName.trim() || undefined, city: editCity.trim() || null },
        token
      );
      showSuccess('Profile updated.');
      setEditingProfile(false);
      await queryClient.invalidateQueries({ queryKey: ['customer-profile', token] });
    } catch (err) {
      showError(err instanceof WebApiError ? err.message : 'Could not update profile.');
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

  const signOut = () => {
    clearCustomerToken();
    setToken(null);
    setBooking(null);
    setOtpSent(false);
    setOtp('');
  };

  // ---------- Not signed in ----------
  if (!token) {
    return (
      <div className="mx-auto max-w-md px-4 py-8 sm:py-14">
        <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
          <div className="relative h-36 bg-gradient-to-br from-primary to-emerald-800 sm:h-44">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/images/farm-living-deck.jpg"
              alt="Roamio farmhouse"
              className="h-full w-full object-cover opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
            <div className="absolute bottom-3 left-5 right-5">
              <h1 className="font-serif text-2xl font-bold text-white">Welcome to Roamio</h1>
              <p className="text-xs text-white/80">Your farm stays, all in one place</p>
            </div>
          </div>

          <div className="space-y-4 p-6">
            <p className="text-sm text-ink-muted">
              Sign in with your mobile number via 6-digit OTP to view bookings, manage your
              profile and get member benefits.
            </p>

            <div>
              <label htmlFor="acc-phone" className="mb-1 block text-xs font-semibold text-ink-muted">
                Mobile Number
              </label>
              <input
                id="acc-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg border border-border px-3.5 py-3 text-sm"
              />
            </div>

            {!otpSent ? (
              <button
                type="button"
                disabled={busy || phone.trim().length < 10}
                onClick={() => void handleRequestOtp()}
                className={`w-full rounded-lg px-4 py-3 text-sm font-semibold transition-colors ${
                  busy
                    ? 'bg-[#8FAE91] text-[#1B3829]'
                    : 'bg-[#1B3829] text-white hover:bg-[#234735] active:bg-[#8FAE91] active:text-[#1B3829] disabled:cursor-not-allowed disabled:opacity-60'
                }`}
              >
                {busy ? 'Sending...' : 'Send OTP'}
              </button>
            ) : (
              <div className="space-y-3">
                <input
                  aria-label="OTP code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit OTP"
                  className="w-full rounded-lg border border-border px-3.5 py-3 text-center text-lg font-bold tracking-[0.5em]"
                />
                <button
                  type="button"
                  disabled={busy || otp.trim().length !== 6}
                  onClick={() => void handleVerifyOtp()}
                  className={`w-full rounded-lg px-4 py-3 text-sm font-semibold transition-colors ${
                    busy
                      ? 'bg-[#8FAE91] text-[#1B3829]'
                      : 'bg-[#1B3829] text-white hover:bg-[#234735] active:bg-[#8FAE91] active:text-[#1B3829] disabled:cursor-not-allowed disabled:opacity-60'
                  }`}
                >
                  {busy ? 'Verifying...' : 'Verify & Sign in'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtp('');
                  }}
                  className="w-full text-center text-xs font-semibold text-primary underline"
                >
                  Change number
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------- Signed in ----------
  const profile = profileQuery.data;
  const firstName = (profile?.fullName ?? 'Guest').split(' ')[0];
  const memberSince = profile?.createdAt
    ? new Date(profile.createdAt).getFullYear()
    : null;

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:py-10">
      {/* Welcome hero */}
      <div className="relative overflow-hidden rounded-2xl shadow-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/images/villa-hero.jpg"
          alt=""
          className="h-40 w-full object-cover sm:h-52"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
        <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-white/70">
              {memberSince ? `Member since ${memberSince}` : 'Roamio Member'}
            </p>
            <h1 className="font-serif text-2xl font-bold text-white sm:text-3xl">
              Namaste, {firstName}
            </h1>
            <p className="mt-0.5 text-xs text-white/80">
              {stats.upcoming > 0
                ? `${stats.upcoming} upcoming ${stats.upcoming === 1 ? 'stay' : 'stays'} — plan your next escape!`
                : 'Your next farmhouse escape is waiting for you.'}
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="shrink-0 rounded-full border border-white/40 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur"
          >
            Sign out
          </button>
        </div>
      </div>

      {/* Profile card */}
      <div className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary font-serif text-xl font-bold text-primary-foreground">
            {firstName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            {editingProfile ? (
              <div className="space-y-2">
                <input
                  aria-label="Full name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-md border border-border px-3 py-2 text-sm"
                />
                <input
                  aria-label="City"
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  placeholder="City"
                  className="w-full rounded-md border border-border px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveProfile()}
                    className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                      busy
                        ? 'bg-[#8FAE91] text-[#1B3829]'
                        : 'bg-[#1B3829] text-white hover:bg-[#234735] active:bg-[#8FAE91] active:text-[#1B3829] disabled:opacity-60'
                    }`}
                  >
                    {busy ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="rounded-md border border-border px-4 py-1.5 text-xs font-semibold text-ink-muted"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="truncate font-serif text-lg font-bold text-ink">
                  {profile?.fullName ?? 'Guest'}
                </p>
                <p className="truncate text-sm text-ink-muted">
                  {profile?.phone ?? profile?.email ?? ''}
                  {profile?.city ? ` · ${profile.city}` : ''}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditName(profile?.fullName ?? '');
                    setEditCity(profile?.city ?? '');
                    setEditingProfile(true);
                  }}
                  className="mt-1 text-xs font-semibold text-primary underline"
                >
                  Edit profile
                </button>
              </>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="mt-4 grid grid-cols-3 divide-x divide-border rounded-xl bg-cream/60 py-3 text-center">
          <div>
            <p className="font-serif text-xl font-bold text-primary">{stats.total}</p>
            <p className="text-[11px] font-medium text-ink-muted">Total Bookings</p>
          </div>
          <div>
            <p className="font-serif text-xl font-bold text-emerald-700">{stats.upcoming}</p>
            <p className="text-[11px] font-medium text-ink-muted">Upcoming</p>
          </div>
          <div>
            <p className="font-serif text-xl font-bold text-ink">{stats.completed}</p>
            <p className="text-[11px] font-medium text-ink-muted">Completed</p>
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link
          href="/search"
          className="rounded-xl border border-border bg-surface p-4 text-center transition-shadow hover:shadow-sm"
        >
          <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Icon d={ICONS.home} />
          </span>
          <p className="mt-2 text-xs font-semibold text-ink">Explore Farmhouses</p>
        </Link>
        <Link
          href="/faq"
          className="rounded-xl border border-border bg-surface p-4 text-center transition-shadow hover:shadow-sm"
        >
          <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Icon d={ICONS.help} />
          </span>
          <p className="mt-2 text-xs font-semibold text-ink">Help &amp; FAQs</p>
        </Link>
        {supportTel && (
          <a
            href={supportTel}
            className="rounded-xl border border-border bg-surface p-4 text-center transition-shadow hover:shadow-sm"
          >
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Icon d={ICONS.phone} />
            </span>
            <p className="mt-2 text-xs font-semibold text-ink">Call Support</p>
          </a>
        )}
        <Link
          href="/contact"
          className="rounded-xl border border-border bg-surface p-4 text-center transition-shadow hover:shadow-sm"
        >
          <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-700">
            <Icon d={ICONS.mail} />
          </span>
          <p className="mt-2 text-xs font-semibold text-ink">Contact Us</p>
        </Link>
      </div>

      {/* Bookings */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-ink">Your Bookings</h2>
          <Link href="/search" className="text-xs font-semibold text-primary underline">
            Book a new stay →
          </Link>
        </div>

        {bookingsQuery.isLoading ? (
          <div className="h-24 animate-pulse rounded-xl bg-stone-200/80" />
        ) : bookingsQuery.isError ? (
          <p className="text-sm text-rose-700">Unable to load bookings.</p>
        ) : bookings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-surface p-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/images/farm-bonfire-evening.jpg"
              alt=""
              className="mx-auto h-24 w-full max-w-xs rounded-lg object-cover"
            />
            <p className="mt-3 text-sm font-semibold text-ink">No escapes booked yet</p>
            <p className="mt-1 text-xs text-ink-muted">
              Your first farmhouse memory is one tap away.
            </p>
            <Link
              href="/search"
              className="mt-3 inline-block rounded-lg bg-[#1B3829] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#234735] active:bg-[#8FAE91] active:text-[#1B3829]"
            >
              Find a Farmhouse
            </Link>
          </div>
        ) : (
          bookings.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={busy}
              onClick={() => void openBooking(item)}
              className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-shadow hover:shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold text-ink">{item.farmhouse.name}</p>
                  {stateChip(item.bookingState)}
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  {item.referenceCode} · {formatDateRange(item.checkIn, item.checkOut)} ·{' '}
                  {item.guestCount} {item.guestCount === 1 ? 'guest' : 'guests'}
                </p>
                <p className="mt-1 text-sm font-bold text-primary">
                  {formatInrFromPaise(item.totalPaise)}
                </p>
              </div>
              <span className="text-ink-muted">›</span>
            </button>
          ))
        )}
      </div>

      {/* Booking detail */}
      {booking && (
        <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <Link
                href={`/farmhouses/${booking.farmhouse.slug}`}
                className="font-serif text-xl font-bold text-ink hover:text-primary hover:underline"
              >
                {booking.farmhouse.name}
              </Link>
              <p className="text-xs text-ink-muted">
                Ref: {booking.referenceCode} · {formatDateRange(booking.checkIn, booking.checkOut)}
              </p>
            </div>
            {stateChip(booking.bookingState)}
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl bg-cream/60 p-4 text-sm sm:grid-cols-4">
            <div>
              <span className="text-xs text-ink-muted">Total</span>
              <p className="font-bold">{formatInrFromPaise(booking.totalPaise)}</p>
            </div>
            <div>
              <span className="text-xs text-ink-muted">Paid</span>
              <p className="font-bold text-emerald-800">{formatInrFromPaise(booking.paidPaise)}</p>
            </div>
            <div>
              <span className="text-xs text-ink-muted">Guests</span>
              <p className="font-bold">{booking.guestCount}</p>
            </div>
            <div>
              <span className="text-xs text-ink-muted">Check-in</span>
              <p className="font-bold">{booking.checkIn}</p>
            </div>
          </div>

          {(booking.bookingState === BookingState.CONFIRMED ||
            booking.bookingState === BookingState.REQUESTED ||
            booking.bookingState === BookingState.APPROVED) && (
            <div className="border-t border-border pt-4 space-y-2">
              <input
                aria-label="Cancellation reason"
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation (optional)"
                className="w-full rounded-lg border border-border px-3.5 py-2.5 text-sm"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancelBooking()}
                className="w-full rounded-lg bg-rose-700 px-4 py-2.5 text-xs font-semibold text-white sm:w-auto"
              >
                Cancel Booking
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setBooking(null)}
            className="w-full text-center text-xs font-semibold text-ink-muted underline"
          >
            Close details
          </button>
        </div>
      )}
    </div>
  );
}
