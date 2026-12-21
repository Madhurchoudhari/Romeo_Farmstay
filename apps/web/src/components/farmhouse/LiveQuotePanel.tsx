'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  BookingKind,
  type DayUseSlotInfo,
  type SearchFarmhouseItem,
} from '@romeo/shared';
import { webApi } from '@/lib/apiClient';
import { addDaysIso, formatInrFromPaise, getTodayIsoInTimezone } from '@/lib/format';
import { saveSearchState } from '@/lib/storage';

interface LiveQuotePanelProps {
  farmhouse: SearchFarmhouseItem;
  dayUseSlots?: DayUseSlotInfo[];
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
  initialStayKind?: 'OVERNIGHT' | 'DAY_USE';
  initialSlotId?: string;
}

type BookingType = 'FULL_DAY' | 'HALF_DAY';

export function LiveQuotePanel({
  farmhouse,
  dayUseSlots = [],
  initialCheckIn,
  initialCheckOut,
  initialGuests,
  initialStayKind,
  initialSlotId,
}: LiveQuotePanelProps) {
  const router = useRouter();
  const today = getTodayIsoInTimezone('Asia/Kolkata');
  const hasSlots = dayUseSlots.length > 0;

  const [bookingType, setBookingType] = useState<BookingType>(() => {
    if (!hasSlots) return 'FULL_DAY';
    return initialStayKind === 'DAY_USE' ? 'HALF_DAY' : 'FULL_DAY';
  });
  const [checkIn, setCheckIn] = useState(initialCheckIn ?? addDaysIso(today, 2));
  const [checkOut, setCheckOut] = useState(initialCheckOut ?? addDaysIso(today, 4));
  const [guests, setGuests] = useState(initialGuests ?? 2);
  // Half-day state: one date + one admin-defined slot
  const [halfDate, setHalfDate] = useState(
    initialStayKind === 'DAY_USE' ? (initialCheckIn ?? addDaysIso(today, 1)) : addDaysIso(today, 1)
  );
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(
    initialStayKind === 'DAY_USE' && hasSlots ? (initialSlotId ?? dayUseSlots[0]?.id ?? null) : null
  );

  const maxCap =
    farmhouse.maxGuests + (farmhouse.allowExtraGuests ? farmhouse.extraGuestLimit : 0);

  const isHalfDay = bookingType === 'HALF_DAY';
  const stayKind = isHalfDay ? BookingKind.DAY_USE : BookingKind.OVERNIGHT;

  // Dates sent to the API — for half-day the span is derived from the chosen date.
  const effective = useMemo(() => {
    if (isHalfDay && halfDate) {
      return { checkIn: halfDate, checkOut: addDaysIso(halfDate, 1) };
    }
    return { checkIn, checkOut };
  }, [isHalfDay, halfDate, checkIn, checkOut]);

  const slotUsages = useMemo(
    () => (isHalfDay && selectedSlotId && halfDate ? [{ slotId: selectedSlotId, date: halfDate }] : []),
    [isHalfDay, selectedSlotId, halfDate]
  );

  const canQuote = isHalfDay
    ? Boolean(halfDate && selectedSlotId)
    : Boolean(checkIn && checkOut && checkOut > checkIn && guests >= 1);

  const quoteQuery = useQuery({
    queryKey: [
      'farmhouse-quote',
      farmhouse.id,
      stayKind,
      effective.checkIn,
      effective.checkOut,
      guests,
      selectedSlotId,
      halfDate,
    ],
    queryFn: () =>
      webApi
        .postQuote({
          farmhouseId: farmhouse.id,
          checkIn: effective.checkIn,
          checkOut: effective.checkOut,
          guests,
          bookingKind: stayKind,
          slotUsages,
        })
        .then((r) => r.data),
    enabled: canQuote,
  });

  const configQuery = useQuery({
    queryKey: ['public-config'],
    queryFn: () => webApi.getPublicConfig().then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
  const supportPhone = configQuery.data?.supportPhone ?? null;
  const supportTel = supportPhone ? `tel:${supportPhone.replace(/[^\d+]/g, '')}` : null;

  const handleBook = () => {
    saveSearchState({
      location: farmhouse.city ?? '',
      check_in: effective.checkIn,
      check_out: effective.checkOut,
      guests,
    });
    const qs = new URLSearchParams({
      farmhouseId: farmhouse.id,
      slug: farmhouse.slug,
      name: farmhouse.name,
      mode: farmhouse.bookingMode,
      check_in: effective.checkIn,
      check_out: effective.checkOut,
      guests: String(guests),
      stay: stayKind,
    });
    if (slotUsages.length > 0) {
      qs.set('slots', slotUsages.map((u) => `${u.slotId}:${u.date}`).join(','));
    }
    router.push(`/checkout?${qs.toString()}`);
  };

  const isAvailable = quoteQuery.data?.availability_status === 'AVAILABLE';
  const quote = quoteQuery.data?.quote;
  const bookDisabled = !isAvailable || quoteQuery.isLoading || !canQuote;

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

        {hasSlots && (
          <div className="mt-4">
            <label htmlFor="booking-type" className="mb-1 block text-xs font-semibold text-ink-muted">
              Booking type
            </label>
            <select
              id="booking-type"
              value={bookingType}
              onChange={(e) => setBookingType(e.target.value as BookingType)}
              className="w-full rounded-md border border-border px-2.5 py-2 text-sm"
            >
              <option value="FULL_DAY">Full booking</option>
              <option value="HALF_DAY">Half day booking</option>
            </select>
          </div>
        )}

        {isHalfDay ? (
          <>
            <div className="mt-4">
              <label htmlFor="half-date" className="mb-1 block text-xs font-semibold text-ink-muted">
                Select date
              </label>
              <input
                id="half-date"
                type="date"
                min={today}
                value={halfDate}
                onChange={(e) => setHalfDate(e.target.value)}
                className="w-full rounded-md border border-border px-2.5 py-2 text-sm"
              />
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-semibold text-ink-muted">Choose a slot</p>
              {dayUseSlots.map((slot) => {
                const selected = selectedSlotId === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSelectedSlotId(slot.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-left transition ${
                      selected
                        ? 'border-primary bg-primary/10 ring-1 ring-primary'
                        : 'border-border bg-cream/50 hover:border-primary/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{slot.name}</p>
                      <p className="text-[11px] text-ink-muted">
                        {slot.startTime} – {slot.endTime}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-primary">
                      {formatInrFromPaise(slot.pricePaise)}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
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
            </div>

            <div className="mt-4">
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
          </>
        )}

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
              <div className="rounded bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800">
                <p>
                  Unavailable for selected dates ({quoteQuery.data.unavailable_reason ?? 'Conflict'}).
                </p>
                {supportTel && (
                  <a
                    href={supportTel}
                    className="mt-1.5 inline-flex items-center gap-1 font-semibold text-primary underline"
                  >
                    📞 Call Support Team
                  </a>
                )}
              </div>
            )}
            {quote && quote.nightlyRates.length > 0 && (
              <div className="flex justify-between text-ink-muted">
                <span>
                  Accommodation ({isHalfDay ? `${quote.nights} day use` : `${quote.nights} nights`})
                </span>
                <span>{formatInrFromPaise(quote.accommodationPaise)}</span>
              </div>
            )}
            {quote &&
              quote.slotUsages.map((su) => (
                <div key={`${su.slotId}:${su.date}`} className="flex justify-between text-ink-muted">
                  <span>
                    {su.name} · {su.startTime}–{su.endTime} · {su.date}
                  </span>
                  <span>{formatInrFromPaise(su.amountPaise)}</span>
                </div>
              ))}
            {quote && quote.extraGuestPaise > 0 && (
              <div className="flex justify-between text-ink-muted">
                <span>Extra guests ({quote.extraGuests})</span>
                <span>{formatInrFromPaise(quote.extraGuestPaise)}</span>
              </div>
            )}
            <div className="flex justify-between text-ink-muted">
              <span>Taxes &amp; Fees</span>
              <span>
                {formatInrFromPaise(
                  (quote?.taxPaise ?? 0) + (quote?.serviceFeePaise ?? 0)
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
          disabled={bookDisabled}
          onClick={handleBook}
          className={`mt-4 hidden w-full rounded-md px-4 py-3 text-sm font-semibold transition-colors sm:block ${
            bookDisabled
              ? 'cursor-not-allowed bg-[#1B3829]/50 text-white'
              : 'bg-[#1B3829] text-white hover:bg-[#234735] active:bg-[#8FAE91] active:text-[#1B3829]'
          }`}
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
          disabled={bookDisabled}
          onClick={handleBook}
          className={`rounded-md px-5 py-2.5 text-sm font-semibold transition-colors ${
            bookDisabled
              ? 'bg-[#1B3829]/50 text-white'
              : 'bg-[#1B3829] text-white hover:bg-[#234735] active:bg-[#8FAE91] active:text-[#1B3829]'
          }`}
        >
          {farmhouse.bookingMode === 'INSTANT' ? 'Book Now' : 'Request'}
        </button>
      </div>
    </>
  );
}
