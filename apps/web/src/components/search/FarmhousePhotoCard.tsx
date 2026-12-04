'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, MapPin, ShieldCheck, Users } from 'lucide-react';
import type { SearchFarmhouseItem } from '@romeo/shared';
import { formatInrFromPaise } from '@/lib/format';
import { getFarmhouseGallery } from '@/lib/mediaFallback';

interface FarmhousePhotoCardProps {
  farmhouse: SearchFarmhouseItem;
  checkIn: string;
  checkOut: string;
  guests: number;
}

export function FarmhousePhotoCard({
  farmhouse,
  checkIn,
  checkOut,
  guests,
}: FarmhousePhotoCardProps) {
  const photos = getFarmhouseGallery(farmhouse.slug);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const activePhoto = photos[photoIdx] ?? photos[0];
  const detailHref = `/farmhouses/${farmhouse.slug}?check_in=${checkIn}&check_out=${checkOut}&guests=${guests}`;

  const prevPhoto = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPhotoIdx((prev) => (prev === 0 ? photos.length - 1 : prev - 1));
  };

  const nextPhoto = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    setPhotoIdx((prev) => (prev + 1) % photos.length);
  };

  useEffect(() => {
    if (photos.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setPhotoIdx((prev) => (prev + 1) % photos.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [photos.length, paused]);

  return (
    <article
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Multi-Photo Carousel Header */}
      <Link href={detailHref} className="relative block aspect-[4/3] w-full overflow-hidden bg-[#234735]">
        <div key={activePhoto.url} className="absolute inset-0 animate-photo-swap">
          <Image
            src={activePhoto.url}
            alt={`${farmhouse.name} — ${activePhoto.caption}`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover"
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B3829]/70 via-black/10 to-black/25"
        />

        {/* Top Badges */}
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className="rounded-full bg-[#234735]/90 px-3 py-1 text-[11px] font-semibold tracking-wide text-white backdrop-blur-xs">
            {farmhouse.bookingMode === 'INSTANT' ? 'Instant Book' : 'Request to Book'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#26332B]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#234735]" />
            Verified
          </span>
        </div>

        {/* Carousel Arrows */}
        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={prevPhoto}
              aria-label={`Previous photo of ${farmhouse.name}`}
              className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white opacity-90 backdrop-blur-xs transition hover:bg-black/75 sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={nextPhoto}
              aria-label={`Next photo of ${farmhouse.name}`}
              className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white opacity-90 backdrop-blur-xs transition hover:bg-black/75 sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5">
              {photos.slice(0, 5).map((p, idx) => (
                <span
                  key={p.id}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === photoIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/60'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </Link>

      {/* Card Body */}
      <Link href={detailHref} className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <MapPin className="h-3.5 w-3.5 text-primary" />
            <span>
              {[farmhouse.city, farmhouse.state].filter(Boolean).join(', ') || 'India'}
            </span>
          </div>

          <h3 className="mt-1.5 font-serif text-xl font-bold text-ink transition-colors group-hover:text-primary">
            {farmhouse.name}
          </h3>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1 rounded-md bg-cream px-2.5 py-1 font-medium text-ink">
              <Users className="h-3.5 w-3.5 text-primary" />
              Up to {farmhouse.maxGuests} guests
            </span>
            <span className="rounded-md bg-cream px-2.5 py-1 font-medium text-ink">
              Min {farmhouse.minNights} night{farmhouse.minNights === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-end justify-between border-t border-border pt-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">Starting from</p>
            <p className="text-base font-bold text-primary">
              {farmhouse.starting_price_paise !== null
                ? `${formatInrFromPaise(farmhouse.starting_price_paise)} / night`
                : 'View live quote'}
            </p>
          </div>
          <span className="inline-flex min-h-[38px] items-center rounded-full bg-primary/10 px-4 py-1.5 text-xs font-semibold text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            View Stay &rarr;
          </span>
        </div>
      </Link>
    </article>
  );
}
