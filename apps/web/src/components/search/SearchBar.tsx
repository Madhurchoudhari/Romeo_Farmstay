'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, MapPin, Search, Users } from 'lucide-react';
import { addDaysIso, diffNights, getTodayIsoInTimezone } from '@/lib/format';
import { loadSearchState, saveSearchState } from '@/lib/storage';
import { SingleDatePicker } from '@/components/ui/SingleDatePicker';

interface SearchBarProps {
  initialLocation?: string;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
  minNightsHint?: number;
  horizonDays?: number;
}

const DEFAULT_LOCATION = 'Chhatrapati Sambhajinagar';

const isoToDmY = (iso: string): string =>
  iso && iso.length === 10 ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : '';

const dmyToIso = (dmy: string): string => {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(dmy);
  if (!m) return '';
  const [, dd, mm, yyyy] = m;
  return `${yyyy}-${mm}-${dd}`;
};

const maskDateInput = (value: string): string => {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  return parts.join('-');
};

export function SearchBar({
  initialLocation,
  initialCheckIn,
  initialCheckOut,
  initialGuests,
  minNightsHint = 1,
  horizonDays = 365,
}: SearchBarProps) {
  const router = useRouter();
  const today = getTodayIsoInTimezone('Asia/Kolkata');
  const maxDate = addDaysIso(today, horizonDays);
  const [location, setLocation] = useState(initialLocation ?? DEFAULT_LOCATION);
  const [checkIn, setCheckIn] = useState(isoToDmY(initialCheckIn ?? addDaysIso(today, 2)));
  const [checkOut, setCheckOut] = useState(isoToDmY(initialCheckOut ?? addDaysIso(today, 4)));
  const [guests, setGuests] = useState<number>(initialGuests ?? 4);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const checkInIso = dmyToIso(checkIn);
  const checkOutIso = dmyToIso(checkOut);

  useEffect(() => {
    const saved = loadSearchState();
    if (!saved) return;
    if (!initialLocation) setLocation(saved.location || DEFAULT_LOCATION);
    if (!initialCheckIn && saved.check_in) setCheckIn(isoToDmY(saved.check_in));
    if (!initialCheckOut && saved.check_out) setCheckOut(isoToDmY(saved.check_out));
    if (!initialGuests) setGuests(saved.guests ?? 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nights = checkInIso && checkOutIso ? diffNights(checkInIso, checkOutIso) : 0;

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!checkInIso || !checkOutIso) {
      setError('Please enter valid dates in dd-mm-yyyy format.');
      return;
    }
    if (checkInIso < today) {
      setError('Check-in date cannot be in the past.');
      return;
    }
    if (checkOutIso <= checkInIso) {
      setError('Check-out date must be after check-in date.');
      return;
    }
    if (checkOutIso > maxDate) {
      setError(`Bookings are open up to ${horizonDays} days ahead.`);
      return;
    }
    if (guests < 1) {
      setError('At least 1 guest is required.');
      return;
    }

    setError('');
    setSubmitting(true);
    saveSearchState({ location: location.trim(), check_in: checkInIso, check_out: checkOutIso, guests });

    const qs = new URLSearchParams({
      check_in: checkInIso,
      check_out: checkOutIso,
      guests: String(guests),
    });
    if (location.trim()) qs.set('location', location.trim());
    router.push(`/search?${qs.toString()}`);
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-label="Search farmhouses"
      className="rounded-xl border border-border bg-surface p-4 shadow-md"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-1">
          <label
            htmlFor="search-location"
            className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-ink-muted"
          >
            <MapPin className="h-3.5 w-3.5 text-primary" />
            Location
          </label>
          <input
            id="search-location"
            type="text"
            placeholder="e.g. Chhatrapati Sambhajinagar"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full rounded-lg border border-border bg-cream/60 px-3 py-2.5 text-sm text-ink transition focus:border-primary"
          />
        </div>

        <div>
          <label
            htmlFor="search-checkin"
            className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-ink-muted"
          >
            <Calendar className="h-3.5 w-3.5 text-primary" />
            Check-in
          </label>
          <div className="flex gap-2">
            <input
              id="search-checkin"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="dd-mm-yyyy"
              maxLength={10}
              value={checkIn}
              onChange={(e) => {
                const nextIn = maskDateInput(e.target.value);
                setCheckIn(nextIn);
                const nextInIso = dmyToIso(nextIn);
                if (nextInIso && checkOutIso && checkOutIso <= nextInIso) {
                  setCheckOut(isoToDmY(addDaysIso(nextInIso, Math.max(1, minNightsHint))));
                }
              }}
              className="w-full rounded-lg border border-border bg-cream/60 px-3 py-2.5 text-sm text-ink transition focus:border-primary"
            />
            <SingleDatePicker
              value={checkInIso}
              minDate={today}
              maxDate={maxDate}
              onChange={(iso) => {
                setCheckIn(isoToDmY(iso));
                if (checkOutIso && checkOutIso <= iso) {
                  setCheckOut(isoToDmY(addDaysIso(iso, Math.max(1, minNightsHint))));
                }
              }}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="search-checkout"
            className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-ink-muted"
          >
            <Calendar className="h-3.5 w-3.5 text-primary" />
            Check-out
          </label>
          <div className="flex gap-2">
            <input
              id="search-checkout"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="dd-mm-yyyy"
              maxLength={10}
              value={checkOut}
              onChange={(e) => setCheckOut(maskDateInput(e.target.value))}
              className="w-full rounded-lg border border-border bg-cream/60 px-3 py-2.5 text-sm text-ink transition focus:border-primary"
            />
            <SingleDatePicker
              value={checkOutIso}
              minDate={checkInIso || today}
              maxDate={maxDate}
              onChange={(iso) => setCheckOut(isoToDmY(iso))}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="search-guests"
            className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-ink-muted"
          >
            <Users className="h-3.5 w-3.5 text-primary" />
            Guests
          </label>
          <input
            id="search-guests"
            type="number"
            min={1}
            max={50}
            value={guests}
            onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))}
            className="w-full rounded-lg border border-border bg-cream/60 px-3 py-2.5 text-sm text-ink transition focus:border-primary"
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm transition-all duration-250 hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-70 ${
              submitting
                ? 'bg-[#8FAE91] text-[#1B3829]'
                : 'bg-[#1B3829] text-white hover:bg-[#234735] active:bg-[#8FAE91] active:text-[#1B3829]'
            }`}
          >
            <Search className="h-4 w-4" />
            Search
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <span>
          {nights > 0 ? `${nights} night${nights > 1 ? 's' : ''} selected` : 'Select stay dates'}
          {minNightsHint > 1 ? ` · Minimum stay: ${minNightsHint} nights` : ''}
        </span>
        {error && (
          <span role="alert" className="font-medium text-rose-700">
            {error}
          </span>
        )}
      </div>
    </form>
  );
}
