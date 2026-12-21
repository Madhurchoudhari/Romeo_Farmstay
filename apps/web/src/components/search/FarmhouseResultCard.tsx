'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarCheck2, MapPin, Sparkles } from 'lucide-react';
import {
  AvailabilityStatus,
  UnavailableReason,
  type SearchFarmhouseItem,
} from '@romeo/shared';
import { formatDateRange, formatInrFromPaise } from '@/lib/format';
import { getFarmhouseGallery } from '@/lib/mediaFallback';

const REASON_LABELS: Record<UnavailableReason, string> = {
  [UnavailableReason.BOOKED]: 'Booked for selected dates',
  [UnavailableReason.BLOCKED]: 'Blocked by host',
  [UnavailableReason.MIN_STAY]: 'Below minimum stay',
  [UnavailableReason.MAX_STAY]: 'Exceeds maximum stay',
  [UnavailableReason.HORIZON]: 'Outside booking horizon',
  [UnavailableReason.CAPACITY]: 'Exceeds guest capacity',
};

interface FarmhouseResultCardProps {
  item: SearchFarmhouseItem;
  checkIn: string;
  checkOut: string;
  guests: number;
  onSwitchDates: (item: SearchFarmhouseItem) => void;
}

export function FarmhouseResultCard({
  item,
  checkIn,
  checkOut,
  guests,
  onSwitchDates,
}: FarmhouseResultCardProps) {
  const router = useRouter();
  const isAvailable = item.availability_status === AvailabilityStatus.AVAILABLE;
  const detailHref = `/farmhouses/${item.slug}?check_in=${checkIn}&check_out=${checkOut}&guests=${guests}`;
  const coverPhoto = getFarmhouseGallery(item.slug)[0];

  const shiftLabel = item.suggestion
    ? item.suggestion.shift_days > 0
      ? `arrive ${item.suggestion.shift_days} day${item.suggestion.shift_days > 1 ? 's' : ''} later`
      : `arrive ${Math.abs(item.suggestion.shift_days)} day${Math.abs(item.suggestion.shift_days) > 1 ? 's' : ''} earlier`
    : '';

  return (
    <article
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a,button')) return;
        router.push(detailHref);
      }}
      className={`cursor-pointer overflow-hidden rounded-lg border transition-shadow ${
        isAvailable
          ? 'border-border bg-surface shadow-sm hover:shadow-md'
          : 'border-border/70 bg-stone-100/80 opacity-85'
      }`}
    >
      <div className="grid grid-cols-1 sm:grid-cols-3">
        <div className="relative flex min-h-[200px] flex-col justify-between overflow-hidden bg-[#234735] p-4 text-primary-foreground">
          <Image
            src={coverPhoto.url}
            alt={`${item.name} — ${coverPhoto.caption}`}
            fill
            sizes="(max-width: 640px) 100vw, 33vw"
            className={`object-cover ${isAvailable ? '' : 'grayscale opacity-65'}`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B3829]/80 via-black/20 to-black/35"
          />
          <span
            className={`relative z-10 inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              isAvailable ? 'bg-[#EDF2E9] text-[#234735]' : 'bg-stone-900/85 text-white'
            }`}
          >
            {isAvailable ? 'Available for your dates' : 'Booked'}
          </span>
          <span className="relative z-10 inline-flex items-center gap-1 text-xs font-medium text-white/95">
            <MapPin className="h-3.5 w-3.5 text-sage" />
            {item.city ?? 'India'} · Max {item.maxGuests} guests
          </span>
        </div>

        <div className="flex flex-col justify-between p-5 sm:col-span-2">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-serif text-xl font-bold text-ink">
                <Link href={detailHref} className="transition-colors hover:text-primary">
                  {item.name}
                </Link>
              </h2>
              <span className="rounded border border-border bg-cream px-2 py-0.5 text-xs font-medium text-ink-muted">
                {item.bookingMode === 'INSTANT' ? 'Instant Booking' : 'Request to Book'}
              </span>
            </div>

            {!isAvailable && item.unavailable_reason && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                {REASON_LABELS[item.unavailable_reason]}
              </p>
            )}

            {!isAvailable && item.suggestion && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-sage/60 bg-sage-light px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-ink">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Free if you {shiftLabel}:{' '}
                  {formatDateRange(item.suggestion.check_in, item.suggestion.check_out)} (
                  {item.suggestion.nights} night{item.suggestion.nights > 1 ? 's' : ''})
                </span>
                <button
                  type="button"
                  onClick={() => onSwitchDates(item)}
                  className="rounded bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
                >
                  Switch to these dates
                </button>
              </div>
            )}

            {!isAvailable && !item.suggestion && (
              <p className="mt-2 text-xs text-ink-muted">No free dates within 3 days.</p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-border pt-3">
            <div>
              {item.total_quote_paise !== null ? (
                <>
                  <p className="text-lg font-bold text-primary">
                    {formatInrFromPaise(item.total_quote_paise)}
                  </p>
                  <p className="text-xs text-ink-muted">Base total before taxes &amp; extras</p>
                </>
              ) : (
                <p className="text-sm text-ink-muted">Open farmhouse for quote</p>
              )}
            </div>

            <Link
              href={detailHref}
              className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-semibold ${
                isAvailable
                  ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
                  : 'border border-border bg-surface text-ink hover:bg-cream'
              }`}
            >
              <CalendarCheck2 className="h-4 w-4" />
              {isAvailable ? 'Book Now' : 'View Details'}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
