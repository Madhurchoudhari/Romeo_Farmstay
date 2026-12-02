'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Lock, Timer } from 'lucide-react';
import { useToast } from '@/components/Providers';
import { WebApiError, webApi } from '@/lib/apiClient';
import { diffNights, formatDateRange, formatInrFromPaise } from '@/lib/format';
import {
  clearCheckoutHoldFromDraft,
  loadCheckoutDraft,
  loadCustomerToken,
  saveCheckoutDraft,
  saveCustomerToken,
} from '@/lib/storage';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function CheckoutContent() {
  const sp = useSearchParams();
  const router = useRouter();
  const { showError, showSuccess } = useToast();

  const farmhouseId = sp.get('farmhouseId') ?? '';
  const slug = sp.get('slug') ?? '';
  const farmhouseName = sp.get('name') ?? 'Farmhouse';
  const mode = sp.get('mode') ?? 'INSTANT';
  const checkIn = sp.get('check_in') ?? '';
  const checkOut = sp.get('check_out') ?? '';
  const guests = Number(sp.get('guests') ?? '2');
  const nights = checkIn && checkOut ? diffNights(checkIn, checkOut) : 0;

  const initialDraft = useMemo(() => loadCheckoutDraft(), []);
  const [name, setName] = useState(initialDraft?.name ?? '');
  const [phone, setPhone] = useState(initialDraft?.phone ?? '');
  const [email, setEmail] = useState(initialDraft?.email ?? '');
  const [couponInput, setCouponInput] = useState(initialDraft?.couponCode ?? '');
  const [appliedCoupon, setAppliedCoupon] = useState(initialDraft?.couponCode ?? '');

  // OTP state
  const [customerToken, setCustomerToken] = useState<string | null>(() => loadCustomerToken());
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpBusy, setOtpBusy] = useState(false);

  // Hold & Checkout state
  const [holdId, setHoldId] = useState<string | undefined>(initialDraft?.holdId);
  const [holdExpiresAt, setHoldExpiresAt] = useState<string | undefined>(
    initialDraft?.holdExpiresAt
  );
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [idempotencyKey] = useState(() => `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);

  // Persist non-sensitive draft across refresh
  useEffect(() => {
    saveCheckoutDraft({
      name,
      phone,
      email,
      couponCode: appliedCoupon,
      holdId,
      holdExpiresAt,
    });
  }, [name, phone, email, appliedCoupon, holdId, holdExpiresAt]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  // Hold countdown timer
  useEffect(() => {
    if (!holdExpiresAt) {
      setSecondsLeft(null);
      return;
    }
    const tick = () => {
      const diff = Math.floor((new Date(holdExpiresAt).getTime() - Date.now()) / 1000);
      setSecondsLeft(Math.max(0, diff));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [holdExpiresAt]);

  const quoteQuery = useQuery({
    queryKey: ['checkout-quote', farmhouseId, checkIn, checkOut, guests, appliedCoupon],
    queryFn: () =>
      webApi
        .getQuote({
          farmhouseId,
          check_in: checkIn,
          check_out: checkOut,
          guests,
          coupon: appliedCoupon || undefined,
        })
        .then((r) => r.data),
    enabled: Boolean(farmhouseId && checkIn && checkOut),
  });

  const handleRequestOtp = async () => {
    setOtpError('');
    if (!/^\+?[1-9]\d{7,14}$/.test(phone.trim())) {
      setOtpError('Enter a valid mobile number with country code (e.g. +919811111111).');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await webApi.requestOtp({ phone: phone.trim() });
      setOtpSent(true);
      setResendCooldown(res.data.resendCooldownSeconds);
      showSuccess('6-digit OTP sent to your mobile.');
    } catch (err) {
      setOtpError(err instanceof WebApiError ? err.message : 'Unable to send OTP.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError('');
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setOtpError('Enter the 6-digit OTP.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await webApi.verifyOtp({ phone: phone.trim(), otp: otpCode.trim() });
      saveCustomerToken(res.data.accessToken);
      setCustomerToken(res.data.accessToken);
      showSuccess('Mobile number verified.');
    } catch (err) {
      // Preserve form inputs on OTP failure
      setOtpError(err instanceof WebApiError ? err.message : 'Invalid or expired OTP.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleChangeNumber = () => {
    setCustomerToken(null);
    setOtpSent(false);
    setOtpCode('');
    setOtpError('');
  };

  const handleSubmitCheckout = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setCheckoutError('');

    if (name.trim().length < 2) {
      setCheckoutError('Please enter your full name.');
      return;
    }
    if (!customerToken) {
      setCheckoutError('Please verify your mobile number via OTP first.');
      return;
    }

    setIsSubmitting(true);
    try {
      let activeHoldId = holdId;
      if (!activeHoldId || (secondsLeft !== null && secondsLeft <= 0)) {
        const holdRes = await webApi.createHold(
          {
            farmhouseId,
            checkIn,
            checkOut,
            guestCount: guests,
            couponCode: appliedCoupon || undefined,
            addOnIds: [],
            idempotencyKey: `hold_${idempotencyKey}`,
          },
          customerToken
        );
        activeHoldId = holdRes.data.id;
        setHoldId(activeHoldId);
        setHoldExpiresAt(holdRes.data.expiresAt);
      }

      const chkRes = await webApi.checkout(
        {
          holdId: activeHoldId,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          couponCode: appliedCoupon || undefined,
          addOnIds: [],
          idempotencyKey,
        },
        customerToken
      );

      clearCheckoutHoldFromDraft();
      const statusUrl = `/bookings/${chkRes.data.referenceCode}/status`;

      // Open Razorpay inline if key & order exist; otherwise go straight to server status page
      const rzpKey = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      if (chkRes.data.razorpayOrder && rzpKey && typeof window !== 'undefined' && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: rzpKey,
          amount: chkRes.data.razorpayOrder.amount,
          currency: chkRes.data.razorpayOrder.currency,
          order_id: chkRes.data.razorpayOrder.id,
          name: 'Romeo Farmstay',
          description: `Booking ${chkRes.data.referenceCode}`,
          handler: () => {
            // Never trust client callback alone; navigate to status page to poll server
            router.push(statusUrl);
          },
          modal: {
            ondismiss: () => router.push(statusUrl),
          },
        });
        rzp.open();
      } else {
        router.push(statusUrl);
      }
    } catch (err) {
      const msg =
        err instanceof WebApiError
          ? err.message
          : 'Checkout could not be completed. Your entered details have been saved.';
      setCheckoutError(msg);
      showError(msg);
      // Refresh quote in case price or availability changed
      void quoteQuery.refetch();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!farmhouseId || !checkIn || !checkOut) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <h1 className="font-serif text-2xl font-bold text-ink">No stay selected</h1>
        <Link href="/search" className="mt-4 inline-block text-sm font-semibold text-primary underline">
          Search farmhouses
        </Link>
      </div>
    );
  }

  const quote = quoteQuery.data?.quote;
  const holdExpired = secondsLeft !== null && secondsLeft === 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {/* Top Stay Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <div>
          <h1 className="font-serif text-xl font-bold text-ink">{farmhouseName}</h1>
          <p className="text-xs text-ink-muted">
            {formatDateRange(checkIn, checkOut)} · {nights} night{nights > 1 ? 's' : ''} · {guests}{' '}
            guest{guests > 1 ? 's' : ''}
          </p>
        </div>
        {slug && (
          <Link
            href={`/farmhouses/${slug}?check_in=${checkIn}&check_out=${checkOut}&guests=${guests}`}
            className="text-xs font-semibold text-primary underline"
          >
            Edit dates / guests
          </Link>
        )}
      </div>

      {holdExpiresAt && (
        <div
          role="status"
          className={`mt-4 flex items-center gap-2 rounded-md border px-4 py-2.5 text-xs font-medium ${
            holdExpired
              ? 'border-rose-300 bg-rose-50 text-rose-800'
              : 'border-gold bg-gold/15 text-ink'
          }`}
        >
          <Timer className="h-4 w-4 shrink-0" />
          {holdExpired ? (
            <span>Dates released — your temporary hold expired. Submit again to re-check availability.</span>
          ) : (
            <span>
              Dates held for {Math.floor((secondsLeft ?? 0) / 60)}:
              {String((secondsLeft ?? 0) % 60).padStart(2, '0')}
            </span>
          )}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={(e) => void handleSubmitCheckout(e)} className="space-y-6 lg:col-span-2">
          <div className="rounded-lg border border-border bg-surface p-5 space-y-4">
            <h2 className="font-serif text-lg font-semibold text-ink">Guest Details</h2>

            <div>
              <label htmlFor="chk-name" className="mb-1 block text-xs font-semibold text-ink-muted">
                Full Name *
              </label>
              <input
                id="chk-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="chk-email" className="mb-1 block text-xs font-semibold text-ink-muted">
                Email (optional, for receipt)
              </label>
              <input
                id="chk-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@example.com"
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              />
            </div>

            {/* Inline 6-digit OTP */}
            <div className="border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <label htmlFor="chk-phone" className="block text-xs font-semibold text-ink-muted">
                  Mobile Number (OTP Verification) *
                </label>
                {customerToken && (
                  <button
                    type="button"
                    onClick={handleChangeNumber}
                    className="text-xs font-semibold text-primary underline"
                  >
                    Change number
                  </button>
                )}
              </div>

              <div className="mt-1 flex gap-2">
                <input
                  id="chk-phone"
                  type="tel"
                  disabled={Boolean(customerToken)}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919811111111"
                  className="flex-1 rounded-md border border-border px-3 py-2 text-sm disabled:bg-stone-100"
                />
                {!customerToken && (
                  <button
                    type="button"
                    disabled={otpBusy || resendCooldown > 0}
                    onClick={() => void handleRequestOtp()}
                    className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    {resendCooldown > 0
                      ? `Resend (${resendCooldown}s)`
                      : otpSent
                        ? 'Resend OTP'
                        : 'Send OTP'}
                  </button>
                )}
              </div>

              {customerToken ? (
                <p className="mt-2 text-xs font-medium text-emerald-800">
                  Mobile number verified for guest checkout.
                </p>
              ) : (
                otpSent && (
                  <div className="mt-3 flex gap-2">
                    <input
                      aria-label="6-digit OTP"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      className="flex-1 rounded-md border border-border px-3 py-2 text-sm tracking-widest"
                    />
                    <button
                      type="button"
                      disabled={otpBusy}
                      onClick={() => void handleVerifyOtp()}
                      className="rounded-md bg-terracotta px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {otpBusy ? 'Verifying...' : 'Verify OTP'}
                    </button>
                  </div>
                )
              )}

              {otpError && (
                <p role="alert" className="mt-2 text-xs text-rose-700">
                  {otpError}
                </p>
              )}
            </div>
          </div>

          {checkoutError && (
            <div
              role="alert"
              className="rounded-md border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {checkoutError}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || quoteQuery.data?.availability_status === 'UNAVAILABLE'}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            {isSubmitting
              ? 'Processing...'
              : mode === 'REQUEST_TO_BOOK'
                ? 'Send Booking Request'
                : 'Pay & Confirm Booking'}
          </button>
        </form>

        {/* Price Panel */}
        <aside className="space-y-4">
          <div className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-serif text-lg font-semibold text-ink">Price Breakdown</h2>

            <div className="mt-3 flex gap-2">
              <input
                aria-label="Coupon code"
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Coupon code"
                className="flex-1 rounded-md border border-border px-3 py-1.5 text-xs uppercase"
              />
              <button
                type="button"
                onClick={() => setAppliedCoupon(couponInput.trim())}
                className="rounded-md border border-border bg-cream px-3 py-1.5 text-xs font-semibold text-primary"
              >
                Apply
              </button>
            </div>

            {quote?.coupon && !quote.coupon.applied && quote.coupon.rejectionReason && (
              <p role="alert" className="mt-2 text-xs text-rose-700">
                {quote.coupon.rejectionReason}
              </p>
            )}

            {quote && (
              <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
                <div className="flex justify-between text-ink-muted">
                  <span>Accommodation ({quote.nights} nights)</span>
                  <span>{formatInrFromPaise(quote.accommodationPaise)}</span>
                </div>
                {quote.extraGuestPaise > 0 && (
                  <div className="flex justify-between text-ink-muted">
                    <span>Extra guests</span>
                    <span>{formatInrFromPaise(quote.extraGuestPaise)}</span>
                  </div>
                )}
                {quote.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-800">
                    <span>Discount ({quote.coupon?.code})</span>
                    <span>-{formatInrFromPaise(quote.discountPaise)}</span>
                  </div>
                )}
                <div className="flex justify-between text-ink-muted">
                  <span>Taxes &amp; Fees</span>
                  <span>{formatInrFromPaise(quote.taxPaise + quote.serviceFeePaise)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 font-bold text-primary">
                  <span>Total Payable</span>
                  <span>{formatInrFromPaise(quote.totalPaise)}</span>
                </div>
                <div className="rounded bg-cream p-2.5 text-xs">
                  <div className="flex justify-between font-semibold text-ink">
                    <span>Due now</span>
                    <span>{formatInrFromPaise(quote.amountDueNow)}</span>
                  </div>
                  {quote.amountDueLater > 0 && (
                    <div className="mt-1 flex justify-between text-ink-muted">
                      <span>Balance due later</span>
                      <span>{formatInrFromPaise(quote.amountDueLater)}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-8 text-sm">Loading checkout...</div>}>
      <CheckoutContent />
    </Suspense>
  );
}
