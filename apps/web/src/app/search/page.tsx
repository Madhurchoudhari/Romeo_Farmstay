'use client';

import { Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import type { SearchFarmhouseItem } from '@romeo/shared';
import { FarmhouseResultCard } from '@/components/search/FarmhouseResultCard';
import { SearchBar } from '@/components/search/SearchBar';
import { webApi } from '@/lib/apiClient';
import { addDaysIso, getTodayIsoInTimezone } from '@/lib/format';
import { saveSearchState } from '@/lib/storage';

function SearchResultsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const today = getTodayIsoInTimezone('Asia/Kolkata');

  const location = searchParams.get('location') ?? '';
  const checkIn = searchParams.get('check_in') ?? addDaysIso(today, 2);
  const checkOut = searchParams.get('check_out') ?? addDaysIso(today, 4);
  const guests = Number(searchParams.get('guests') ?? '2');
  const page = Number(searchParams.get('page') ?? '1');
  const sort =
    (searchParams.get('sort') as 'recommended' | 'price_asc' | 'price_desc' | null) ??
    'recommended';

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['public-search', location, checkIn, checkOut, guests, page, sort],
    queryFn: () =>
      webApi.searchFarmhouses({
        location: location || undefined,
        check_in: checkIn,
        check_out: checkOut,
        guests,
        page,
        limit: 10,
        sort,
      }),
  });

  const handleSwitchDates = (item: SearchFarmhouseItem) => {
    if (!item.suggestion) return;
    saveSearchState({
      location,
      check_in: item.suggestion.check_in,
      check_out: item.suggestion.check_out,
      guests,
    });
    const qs = new URLSearchParams({
      check_in: item.suggestion.check_in,
      check_out: item.suggestion.check_out,
      guests: String(guests),
    });
    router.push(`/farmhouses/${item.slug}?${qs.toString()}`);
  };

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set(key, value);
    if (key !== 'page') next.set('page', '1');
    router.push(`/search?${next.toString()}`);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <SearchBar
        initialLocation={location}
        initialCheckIn={checkIn}
        initialCheckOut={checkOut}
        initialGuests={guests}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-2xl font-bold text-ink">
          {location ? `Farmhouses in ${location}` : 'All Farmhouses'}
        </h1>
        <div className="flex items-center gap-2 text-sm">
          <label htmlFor="sort-select" className="text-xs font-medium text-ink-muted">
            Sort by
          </label>
          <select
            id="sort-select"
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink"
          >
            <option value="recommended">Recommended (Available first)</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-lg bg-stone-200/80" />
          <div className="h-44 animate-pulse rounded-lg bg-stone-200/80" />
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">
          {error instanceof Error ? error.message : 'Unable to load farmhouses.'}
        </div>
      ) : !data || data.data.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface p-10 text-center">
          <h2 className="font-serif text-xl font-semibold text-ink">No farmhouses found</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Try clearing your location filter or adjusting your dates.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {data.data.map((item) => (
              <FarmhouseResultCard
                key={item.id}
                item={item}
                checkIn={checkIn}
                checkOut={checkOut}
                guests={guests}
                onSwitchDates={handleSwitchDates}
              />
            ))}
          </div>

          <div className="flex items-center justify-between pt-4 text-xs text-ink-muted">
            <span>
              Page {data.meta.page} of {data.meta.totalPages} ({data.meta.total} farmhouses)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={data.meta.page <= 1}
                onClick={() => updateParam('page', String(data.meta.page - 1))}
                className="rounded border border-border bg-surface px-3 py-1.5 font-medium text-ink disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={data.meta.page >= data.meta.totalPages}
                onClick={() => updateParam('page', String(data.meta.page + 1))}
                className="rounded border border-border bg-surface px-3 py-1.5 font-medium text-ink disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl p-8 text-sm">Loading search...</div>}>
      <SearchResultsContent />
    </Suspense>
  );
}
