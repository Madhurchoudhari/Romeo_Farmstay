'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BookingState, PaymentState } from '@romeo/shared';
import { AlertCircle, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { webApi } from '@/lib/apiClient';
import { formatInrFromPaise } from '@/lib/format';
import { loadCustomerToken } from '@/lib/storage';

export default function BookingStatusPage() {
  const params = useParams<{ ref: string }>();
  const refCode = params.ref;
  const [token, setToken] = useState<string | null>(null);
  const [pollAttempt, setPollAttempt] = useState(0);

  useEffect(() => {
    setToken(loadCustomerToken());
  }, []);

  const statusQuery = useQuery({
    queryKey: ['booking-status', refCode],
    queryFn: () => webApi.getBookingStatus(refCode, token ?? '').then((r) => r.data),
    enabled: Boolean(refCode && token),
  });

  const data = statusQuery.data;
  const isPendingPayment =
    data &&
    (data.booking_state === BookingState.PENDING_PAYMENT ||
      data.booking_state === BookingState.APPROVED) &&
    (data.payment_state === PaymentState.INITIATED ||
      data.payment_state === PaymentState.AUTHORIZED ||
      data.payment_state === PaymentState.UNKNOWN);

  useEffect(() => {
    if (!isPendingPayment || pollAttempt >= 6) return;
    const delayMs = Math.min(15000, 6000 + pollAttempt * 2000);
    const timer = setTimeout(() => {
      setPollAttempt((a) => a + 1);
      void statusQuery.refetch();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [isPendingPayment, pollAttempt, statusQuery]);

  if (!token) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <h1 className="font-serif text-2xl font-bold text-ink">Sign in to view booking status</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Verify your mobile number via OTP in My Bookings to check status for {refCode}.
        </p>
        <Link
          href="/account"
          className="mt-4 inline-block rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          Verify via OTP
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="rounded-lg border border-border bg-surface p-6 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Reference {refCode}
        </p>

        {statusQuery.isLoading ? (
          <div className="mt-6 flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-ink-muted">Checking payment and booking status...</p>
          </div>
        ) : statusQuery.isError ? (
          <div role="alert" className="mt-6 space-y-3 text-rose-700">
            <AlertCircle className="mx-auto h-8 w-8" />
            <p className="text-sm">
              {statusQuery.error instanceof Error
                ? statusQuery.error.message
                : 'Unable to fetch booking status.'}
            </p>
          </div>
        ) : data ? (
          <div className="mt-5 space-y-4">
            {data.booking_state === BookingState.CONFIRMED ? (
              <>
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
                <h1 className="font-serif text-2xl font-bold text-ink">Booking Confirmed!</h1>
                <p className="text-sm text-ink-muted">
                  Your payment is verified and your farmhouse dates are locked.
                </p>
                <Link
                  href={`/bookings/${data.referenceCode}/confirmation?bookingId=${data.bookingId}`}
                  className="inline-block rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
                >
                  View Confirmation &amp; Receipt
                </Link>
              </>
            ) : data.booking_state === BookingState.REQUESTED ? (
              <>
                <Clock className="mx-auto h-10 w-10 text-terracotta" />
                <h1 className="font-serif text-2xl font-bold text-ink">
                  Booking Request Sent
                </h1>
                <p className="text-sm text-ink-muted">
                  Awaiting host approval. No payment has been captured yet—you will receive a
                  payment link once approved.
                </p>
              </>
            ) : isPendingPayment ? (
              <>
                <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
                <h1 className="font-serif text-2xl font-bold text-ink">Checking payment...</h1>
                <p className="text-sm text-ink-muted">
                  We are verifying your payment directly with the gateway. Do not close this page.
                </p>
                <button
                  type="button"
                  onClick={() => void statusQuery.refetch()}
                  className="rounded-md border border-border bg-cream px-4 py-2 text-xs font-semibold text-primary"
                >
                  Recheck now
                </button>
              </>
            ) : data.payment_state === PaymentState.CAPTURED &&
              data.booking_state === BookingState.REFUND_REVIEW ? (
              <>
                <AlertCircle className="mx-auto h-10 w-10 text-amber-700" />
                <h1 className="font-serif text-2xl font-bold text-ink">
                  Payment Received — Review In Progress
                </h1>
                <p className="text-sm text-ink-muted">
                  Your payment was received after the hold expired. Our support team is prioritizing
                  your confirmation or full refund.
                </p>
              </>
            ) : data.booking_state === BookingState.PAYMENT_FAILED ||
              data.booking_state === BookingState.FAILED ? (
              <>
                <AlertCircle className="mx-auto h-10 w-10 text-rose-700" />
                <h1 className="font-serif text-2xl font-bold text-ink">Payment Failed</h1>
                <p className="text-sm text-ink-muted">
                  No booking was confirmed. You can retry checkout while dates remain available.
                </p>
                <Link
                  href="/search"
                  className="inline-block rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
                >
                  Return to Search
                </Link>
              </>
            ) : (
              <>
                <Clock className="mx-auto h-10 w-10 text-ink-muted" />
                <h1 className="font-serif text-2xl font-bold text-ink">
                  Status: {data.booking_state}
                </h1>
                <p className="text-sm text-ink-muted">
                  Amount due: {formatInrFromPaise(data.amount_due_now)}
                </p>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
