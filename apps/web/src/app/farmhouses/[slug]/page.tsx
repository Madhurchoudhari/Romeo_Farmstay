import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import {
  AvailabilityStatus,
  type PublicFarmhouseDetail,
  type SearchFarmhouseItem,
} from '@romeo/shared';
import { LiveQuotePanel } from '@/components/farmhouse/LiveQuotePanel';
import { webApi } from '@/lib/apiClient';
import { getFarmhouseGallery } from '@/lib/mediaFallback';

interface DetailPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ check_in?: string; check_out?: string; guests?: string }>;
}

async function resolveFarmhouse(slug: string): Promise<PublicFarmhouseDetail | null> {
  const res = await webApi.getPublicFarmhouse(slug).catch(() => null);
  return res?.data ?? null;
}

function toQuoteItem(fh: PublicFarmhouseDetail): SearchFarmhouseItem {
  return {
    id: fh.id,
    name: fh.name,
    slug: fh.slug,
    city: fh.city,
    state: fh.state,
    maxGuests: fh.maxGuests,
    allowExtraGuests: fh.allowExtraGuests,
    extraGuestLimit: fh.extraGuestLimit,
    minNights: fh.minNights,
    maxNights: fh.maxNights,
    bookingMode: fh.bookingMode,
    availability_status: AvailabilityStatus.AVAILABLE,
    unavailable_reason: null,
    starting_price_paise: fh.starting_price_paise,
    total_quote_paise: null,
    currency: fh.currency,
    suggestion: null,
  };
}

function humanizeKey(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
}

function renderJsonValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) return value.map(renderJsonValue).filter(Boolean).join(', ');
  return JSON.stringify(value);
}

export async function generateMetadata({ params }: DetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const fh = await resolveFarmhouse(slug);
  if (!fh) return { title: 'Farmhouse Not Found' };

  const heroImage = fh.media.find((m) => m.mediaType === 'IMAGE')?.url;

  return {
    title: fh.name,
    description:
      fh.description?.slice(0, 160) ??
      `Book ${fh.name} in ${fh.city ?? 'India'} for up to ${fh.maxGuests} guests with live availability and transparent INR pricing.`,
    openGraph: {
      title: `${fh.name} | Romeo Farmstay`,
      description: `Private farmhouse stay in ${fh.city ?? 'India'} — ${fh.bookingMode === 'INSTANT' ? 'Instant Booking' : 'Request to Book'}.`,
      type: 'website',
      images: heroImage ? [heroImage] : undefined,
    },
  };
}

export default async function FarmhouseDetailPage({ params, searchParams }: DetailPageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const fh = await resolveFarmhouse(slug);
  if (!fh) notFound();

  const images = getFarmhouseGallery(fh.slug, fh.media);
  const heroImage = images[0];
  const quoteItem = toQuoteItem(fh);
  const cancellationRules = fh.policy?.cancellationRules ?? null;
  const houseRules = fh.policy?.houseRules ?? null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LodgingBusiness',
    name: fh.name,
    description: fh.description ?? undefined,
    image: images.map((m) => m.url),
    address: {
      '@type': 'PostalAddress',
      streetAddress: fh.addressLine1 ?? undefined,
      addressLocality: fh.city ?? undefined,
      addressRegion: fh.state ?? undefined,
      postalCode: fh.pincode ?? undefined,
      addressCountry: 'IN',
    },
    geo:
      fh.latitude !== null && fh.longitude !== null
        ? { '@type': 'GeoCoordinates', latitude: fh.latitude, longitude: fh.longitude }
        : undefined,
    checkinTime: fh.checkInTime,
    checkoutTime: fh.checkOutTime,
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-24 sm:pb-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* SaffronStays-inspired 5-Photo Bento Gallery */}
      <div className="grid grid-cols-1 gap-2.5 overflow-hidden rounded-2xl md:grid-cols-4 md:grid-rows-2">
        <div className="relative h-64 overflow-hidden bg-[#0f1f17] md:col-span-2 md:row-span-2 md:h-[420px]">
          <Image
            src={heroImage.url}
            alt={`${fh.name} — ${heroImage.caption}`}
            fill
            priority
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover transition-transform duration-500 hover:scale-105"
          />
          <span className="absolute bottom-3 left-3 rounded-full bg-[#0f1f17]/80 px-3 py-1 text-xs font-medium text-[#f5f1e8] backdrop-blur-xs">
            {fh.city ?? 'India'}
            {fh.state ? `, ${fh.state}` : ''} · {images.length} photos
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 md:col-span-2 md:row-span-2">
          {images.slice(1, 5).map((m) => (
            <div
              key={m.id}
              className="relative h-32 overflow-hidden bg-[#0f1f17] md:h-full"
            >
              <Image
                src={m.url}
                alt={`${fh.name} — ${m.caption}`}
                fill
                sizes="(max-width: 768px) 50vw, 25vw"
                className="object-cover transition-transform duration-500 hover:scale-105"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div>
            <h1 className="font-serif text-3xl font-bold text-ink">{fh.name}</h1>
            <p className="mt-1 text-sm text-ink-muted">
              {[fh.addressLine1, fh.city, fh.state, fh.pincode].filter(Boolean).join(', ') ||
                fh.city ||
                'India'}
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              Up to {fh.maxGuests} guests
              {fh.allowExtraGuests ? ` (+${fh.extraGuestLimit} extra guests allowed)` : ''} ·{' '}
              {fh.bedrooms} bedroom{fh.bedrooms === 1 ? '' : 's'} · {fh.bathrooms} bathroom
              {fh.bathrooms === 1 ? '' : 's'} · Check-in {fh.checkInTime} / Check-out{' '}
              {fh.checkOutTime}
            </p>
          </div>

          {fh.description && (
            <section className="rounded-lg border border-border bg-surface p-5">
              <h2 className="font-serif text-xl font-semibold text-ink">About this farmhouse</h2>
              <p className="mt-2 whitespace-pre-line text-sm text-ink-muted">{fh.description}</p>
            </section>
          )}

          {fh.amenities.length > 0 && (
            <section className="rounded-lg border border-border bg-surface p-5">
              <h2 className="font-serif text-xl font-semibold text-ink">Amenities</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {fh.amenities.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-full border border-border bg-cream px-3 py-1 text-xs font-medium text-ink"
                  >
                    {a.icon ? `${a.icon} ` : ''}
                    {a.name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold text-ink">House Rules &amp; Booking</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
              <li>
                Booking mode:{' '}
                <strong className="text-ink">
                  {fh.bookingMode === 'INSTANT' ? 'Instant Booking' : 'Request to Book'}
                </strong>
              </li>
              <li>
                Minimum nights: {fh.minNights} · Maximum nights: {fh.maxNights}
              </li>
              <li>Check-in inclusive, check-out exclusive (farmhouse local time).</li>
            </ul>

            {Array.isArray(houseRules) && houseRules.length > 0 && (
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
                {houseRules.map((rule, i) => (
                  <li key={i}>{renderJsonValue(rule) || `Rule ${i + 1}`}</li>
                ))}
              </ul>
            )}
            {houseRules !== null && !Array.isArray(houseRules) && typeof houseRules === 'object' && (
              <dl className="mt-3 space-y-1.5 text-sm text-ink-muted">
                {Object.entries(houseRules as Record<string, unknown>).map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="font-medium text-ink">{humanizeKey(k)}:</dt>
                    <dd>{renderJsonValue(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>

          {cancellationRules && (
            <section className="rounded-lg border border-border bg-surface p-5">
              <h2 className="font-serif text-xl font-semibold text-ink">
                Cancellation Policy
              </h2>
              <dl className="mt-3 space-y-1.5 text-sm text-ink-muted">
                {Object.entries(cancellationRules).map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="font-medium text-ink">{humanizeKey(k)}:</dt>
                    <dd>{renderJsonValue(v)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold text-ink">Verified Stay Reviews</h2>
            <p className="mt-2 text-sm text-ink-muted">
              Verified stay reviews will appear here once guests complete their stays.
            </p>
          </section>
        </div>

        <div>
          <LiveQuotePanel
            farmhouse={quoteItem}
            initialCheckIn={sp.check_in}
            initialCheckOut={sp.check_out}
            initialGuests={sp.guests ? Number(sp.guests) : undefined}
          />
          {fh.contactPhone && (
            <p className="mt-3 text-center text-xs text-ink-muted">
              Questions? Call the host at {fh.contactPhone}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
