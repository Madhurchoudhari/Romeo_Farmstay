'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, CheckCircle2 } from 'lucide-react';
import { webApi } from '@/lib/apiClient';
import { buildIcsContent, formatDateRange, formatInrFromPaise } from '@/lib/format';
import { loadCustomerToken } from '@/lib/storage';

function ConfirmationContent() {
  const params = useParams<{ ref: string }>();
  const sp = useSearchParams();
  const refCode = params.ref;
  const bookingId = sp.get('bookingId') ?? '';
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    setToken(loadCustomerToken());
  }, []);
  const [accountSaved, setAccountSaved] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['confirmation-booking', bookingId],
    queryFn: () => webApi.getBookingById(bookingId, token ?? '').then((r) => r.data),
    enabled: Boolean(bookingId && token),
  });

  const handleDownloadIcs = () => {
    const b = detailQuery.data;
    if (!b) return;
    const ics = buildIcsContent({
      referenceCode: b.referenceCode,
      farmhouseName: b.farmhouse.name,
      checkIn: b.checkIn.slice(0, 10),
      checkOut: b.checkOut.slice(0, 10),
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${b.referenceCode}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="rounded-lg border border-border bg-surface p-6 shadow-sm">
        <div className="flex items-center gap-3 text-emerald-800">
          <CheckCircle2 className="h-7 w-7" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide">Booking Confirmed</p>
            <h1 className="font-serif text-2xl font-bold text-ink">Reference {refCode}</h1>
          </div>
        </div>

        {detailQuery.data ? (
          <div className="mt-6 space-y-4 border-t border-border pt-4 text-sm">
            <div>
              <p className="font-serif text-lg font-semibold text-ink">
                {detailQuery.data.farmhouse.name}
              </p>
              <p className="text-ink-muted">
                {formatDateRange(detailQuery.data.checkIn, detailQuery.data.checkOut)} ·{' '}
                {detailQuery.data.guestCount} guests
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-md bg-cream p-4">
              <div>
                <p className="text-xs text-ink-muted">Paid</p>
                <p className="font-bold text-emerald-800">
                  {formatInrFromPaise(detailQuery.data.paidPaise)}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Balance Due Later</p>
                <p className="font-bold text-ink">
                  {formatInrFromPaise(detailQuery.data.amountDueLater)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2 text-xs font-semibold text-primary hover:bg-cream"
              >
                <CalendarPlus className="h-4 w-4" />
                Add to Calendar (.ics)
              </button>
              <Link
                href="/account"
                className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
              >
                Manage in My Bookings
              </Link>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm text-ink-muted">
            Your booking reference is <strong>{refCode}</strong>. Check your SMS/email for full
            check-in instructions.
          </p>
        )}

        <div className="mt-6 border-t border-border pt-4">
          {accountSaved ? (
            <p className="text-xs font-medium text-emerald-800">
              Your verified mobile number is linked to your guest account for future bookings.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-ink-muted">
                Want faster checkouts next time using your verified mobile number?
              </span>
              <button
                type="button"
                onClick={() => setAccountSaved(true)}
                className="font-semibold text-primary underline"
              >
                Keep my guest account active
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ConfirmationPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl p-8 text-sm">Loading confirmation...</div>}>
      <ConfirmationContent />
    </Suspense>
  );
}
