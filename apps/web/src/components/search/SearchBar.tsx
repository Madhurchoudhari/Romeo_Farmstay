'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, MapPin, Search, Users } from 'lucide-react';
import { addDaysIso, diffNights, getTodayIsoInTimezone } from '@/lib/format';
import { loadSearchState, saveSearchState } from '@/lib/storage';

interface SearchBarProps {
  initialLocation?: string;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
  minNightsHint?: number;
  horizonDays?: number;
}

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
  const saved = typeof window !== 'undefined' ? loadSearchState() : null;

  const [location, setLocation] = useState(initialLocation ?? saved?.location ?? '');
  const [checkIn, setCheckIn] = useState(
    initialCheckIn ?? saved?.check_in ?? addDaysIso(today, 2)
  );
  const [checkOut, setCheckOut] = useState(
    initialCheckOut ?? saved?.check_out ?? addDaysIso(today, 4)
  );
  const [guests, setGuests] = useState<number>(initialGuests ?? saved?.guests ?? 4);
  const [error, setError] = useState('');

  const nights = checkIn && checkOut ? diffNights(checkIn, checkOut) : 0;

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!checkIn || !checkOut) {
      setError('Please select check-in and check-out dates.');
      return;
    }
    if (checkIn < today) {
      setError('Check-in date cannot be in the past.');
      return;
    }
    if (checkOut <= checkIn) {
      setError('Check-out date must be after check-in date.');
      return;
    }
    if (checkOut > maxDate) {
      setError(`Bookings are open up to ${horizonDays} days ahead.`);
      return;
    }
    if (guests < 1) {
      setError('At least 1 guest is required.');
      return;
    }

    setError('');
    saveSearchState({ location: location.trim(), check_in: checkIn, check_out: checkOut, guests });

    const qs = new URLSearchParams({
      check_in: checkIn,
      check_out: checkOut,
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
            placeholder="Lonavala, Karjat..."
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
          <input
            id="search-checkin"
            type="date"
            min={today}
            max={maxDate}
            value={checkIn}
            onChange={(e) => {
              const nextIn = e.target.value;
              setCheckIn(nextIn);
              if (checkOut <= nextIn) {
                setCheckOut(addDaysIso(nextIn, Math.max(1, minNightsHint)));
              }
            }}
            className="w-full rounded-lg border border-border bg-cream/60 px-3 py-2.5 text-sm text-ink transition focus:border-primary"
          />
        </div>

        <div>
          <label
            htmlFor="search-checkout"
            className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-ink-muted"
          >
            <Calendar className="h-3.5 w-3.5 text-primary" />
            Check-out
          </label>
          <input
            id="search-checkout"
            type="date"
            min={checkIn ? addDaysIso(checkIn, 1) : addDaysIso(today, 1)}
            max={maxDate}
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            className="w-full rounded-lg border border-border bg-cream/60 px-3 py-2.5 text-sm text-ink transition focus:border-primary"
          />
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
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-all duration-250 hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-md"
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
