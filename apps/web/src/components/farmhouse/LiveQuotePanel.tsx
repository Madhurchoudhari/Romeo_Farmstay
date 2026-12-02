'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import type { SearchFarmhouseItem } from '@romeo/shared';
import { webApi } from '@/lib/apiClient';
import { addDaysIso, formatInrFromPaise, getTodayIsoInTimezone } from '@/lib/format';
import { saveSearchState } from '@/lib/storage';

interface LiveQuotePanelProps {
  farmhouse: SearchFarmhouseItem;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
}

export function LiveQuotePanel({
  farmhouse,
  initialCheckIn,
  initialCheckOut,
  initialGuests,
}: LiveQuotePanelProps) {
  const router = useRouter();
  const today = getTodayIsoInTimezone('Asia/Kolkata');

  const [checkIn, setCheckIn] = useState(initialCheckIn ?? addDaysIso(today, 2));
  const [checkOut, setCheckOut] = useState(initialCheckOut ?? addDaysIso(today, 4));
  const [guests, setGuests] = useState(initialGuests ?? 2);

  const maxCap =
    farmhouse.maxGuests + (farmhouse.allowExtraGuests ? farmhouse.extraGuestLimit : 0);

  const quoteQuery = useQuery({
    queryKey: ['farmhouse-quote', farmhouse.id, checkIn, checkOut, guests],
    queryFn: () =>
      webApi
        .getQuote({
          farmhouseId: farmhouse.id,
          check_in: checkIn,
          check_out: checkOut,
          guests,
        })
        .then((r) => r.data),
    enabled: Boolean(checkIn && checkOut && checkOut > checkIn && guests >= 1),
  });

  const handleBook = () => {
    saveSearchState({
      location: farmhouse.city ?? '',
      check_in: checkIn,
      check_out: checkOut,
      guests,
    });
    const qs = new URLSearchParams({
      farmhouseId: farmhouse.id,
      slug: farmhouse.slug,
      name: farmhouse.name,
      mode: farmhouse.bookingMode,
      check_in: checkIn,
      check_out: checkOut,
      guests: String(guests),
    });
    router.push(`/checkout?${qs.toString()}`);
  };

  const isAvailable = quoteQuery.data?.availability_status === 'AVAILABLE';

  return (
    <>
      <div className="rounded-lg border border-border bg-surface p-5 shadow-md">
        <div className="flex items-center justify-between">
          <span className="font-serif text-lg font-bold text-primary">
            {farmhouse.starting_price_paise !== null
              ? `${formatInrFromPaise(farmhouse.starting_price_paise)} / night`
              : 'Live Quote'}
          </span>
          <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-semibold text-primary">
            {farmhouse.bookingMode === 'INSTANT' ? 'Instant Booking' : 'Request to Book'}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="q-in" className="mb-1 block text-xs font-semibold text-ink-muted">
              Check-in
            </label>
            <input
              id="q-in"
              type="date"
              min={today}
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
              className="w-full rounded-md border border-border px-2.5 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="q-out" className="mb-1 block text-xs font-semibold text-ink-muted">
              Check-out
            </label>
            <input
              id="q-out"
              type="date"
              min={addDaysIso(checkIn, 1)}
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="w-full rounded-md border border-border px-2.5 py-2 text-sm"
            />
          </div>
          <div className="col-span-2">
            <label htmlFor="q-guests" className="mb-1 block text-xs font-semibold text-ink-muted">
              Guests (max {maxCap})
            </label>
            <input
              id="q-guests"
              type="number"
              min={1}
              max={maxCap}
              value={guests}
              onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-md border border-border px-2.5 py-2 text-sm"
            />
          </div>
        </div>

        {quoteQuery.isLoading ? (
          <div className="mt-4 h-24 animate-pulse rounded bg-stone-200/80" />
        ) : quoteQuery.isError ? (
          <p role="alert" className="mt-4 text-xs text-rose-700">
            {quoteQuery.error instanceof Error
              ? quoteQuery.error.message
              : 'Unable to calculate quote.'}
          </p>
        ) : quoteQuery.data ? (
          <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
            {!isAvailable && (
              <p role="alert" className="rounded bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800">
                Unavailable for selected dates ({quoteQuery.data.unavailable_reason ?? 'Conflict'}).
              </p>
            )}
            <div className="flex justify-between text-ink-muted">
              <span>Accommodation ({quoteQuery.data.quote.nights} nights)</span>
              <span>{formatInrFromPaise(quoteQuery.data.quote.accommodationPaise)}</span>
            </div>
            {quoteQuery.data.quote.extraGuestPaise > 0 && (
              <div className="flex justify-between text-ink-muted">
                <span>Extra guests ({quoteQuery.data.quote.extraGuests})</span>
                <span>{formatInrFromPaise(quoteQuery.data.quote.extraGuestPaise)}</span>
              </div>
            )}
            <div className="flex justify-between text-ink-muted">
              <span>Taxes &amp; Fees</span>
              <span>
                {formatInrFromPaise(
                  quoteQuery.data.quote.taxPaise + quoteQuery.data.quote.serviceFeePaise
                )}
              </span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 font-bold text-primary">
              <span>Total Payable</span>
              <span>{formatInrFromPaise(quoteQuery.data.quote.totalPaise)}</span>
            </div>
            <p className="text-xs text-ink-muted">
              Due now: {formatInrFromPaise(quoteQuery.data.quote.amountDueNow)}
              {quoteQuery.data.quote.amountDueLater > 0
                ? ` · Balance later: ${formatInrFromPaise(quoteQuery.data.quote.amountDueLater)}`
                : ''}
            </p>
          </div>
        ) : null}

        <button
          type="button"
          disabled={!isAvailable || quoteQuery.isLoading}
          onClick={handleBook}
          className="mt-4 hidden w-full rounded-md bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50 sm:block"
        >
          {farmhouse.bookingMode === 'INSTANT' ? 'Continue to Checkout' : 'Request to Book'}
        </button>
      </div>

      {/* Sticky Mobile CTA */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between border-t border-border bg-surface px-4 py-3 shadow-lg sm:hidden">
        <div>
          <p className="text-sm font-bold text-primary">
            {quoteQuery.data
              ? formatInrFromPaise(quoteQuery.data.quote.totalPaise)
              : 'Select dates'}
          </p>
          <p className="text-[11px] text-ink-muted">Inclusive of taxes</p>
        </div>
        <button
          type="button"
          disabled={!isAvailable || quoteQuery.isLoading}
          onClick={handleBook}
          className="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {farmhouse.bookingMode === 'INSTANT' ? 'Book Now' : 'Request'}
        </button>
      </div>
    </>
  );
}
