import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Leaf } from 'lucide-react';
import {
  AvailabilityStatus,
  type PublicFarmhouseDetail,
  type SearchFarmhouseItem,
} from '@romeo/shared';
import { AvailabilityCalendar } from '@/components/farmhouse/AvailabilityCalendar';
import { LiveQuotePanel } from '@/components/farmhouse/LiveQuotePanel';
import { PhotoGallery } from '@/components/farmhouse/PhotoGallery';
import { FarmhousePhotoCard } from '@/components/search/FarmhousePhotoCard';
import { DragScroll } from '@/components/ui/DragScroll';
import { webApi } from '@/lib/apiClient';
import { getFarmhouseGallery } from '@/lib/mediaFallback';
import { getTodayIsoInTimezone, addDaysIso } from '@/lib/format';

interface DetailPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    check_in?: string;
    check_out?: string;
    guests?: string;
    stay?: string;
    slot?: string;
  }>;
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
      title: `${fh.name} | Roamio Farmstay`,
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
  const quoteItem = toQuoteItem(fh);
  const cancellationRules = fh.policy?.cancellationRules ?? null;
  const houseRules = fh.policy?.houseRules ?? null;

  // Similar farmhouses — same city, next-weekend-ish dates, exclude self
  const today = getTodayIsoInTimezone('Asia/Kolkata');
  const simIn = addDaysIso(today, 7);
  const simOut = addDaysIso(today, 9);
  const similar = fh.city
    ? await webApi
        .searchFarmhouses({
          location: fh.city,
          check_in: simIn,
          check_out: simOut,
          guests: 2,
          limit: 8,
        })
        .then((r) => r.data.filter((f) => f.id !== fh.id).slice(0, 4))
        .catch(() => [] as SearchFarmhouseItem[])
    : ([] as SearchFarmhouseItem[]);

  const food = fh.foodInfo;
  const host = fh.hostInfo;
  const loc = fh.locationInfo;
  const mapQuery =
    fh.latitude !== null && fh.longitude !== null
      ? `${fh.latitude},${fh.longitude}`
      : [fh.name, fh.addressLine1, fh.city, fh.state].filter(Boolean).join(', ');
  const propertyTypeLabel =
    fh.propertyType === 'VILLA'
      ? 'Villa'
      : fh.propertyType === 'COTTAGE'
        ? 'Cottage'
        : fh.propertyType === 'TENT'
          ? 'Tent'
          : fh.propertyType === 'FARMHOUSE'
            ? 'Farmhouse'
            : null;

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

      {/* Interactive Photo Gallery */}
      <PhotoGallery images={images} title={fh.name} />
      <p className="mt-2 text-xs text-ink-muted">
        {fh.city ?? 'India'}
        {fh.state ? `, ${fh.state}` : ''} · {images.length} photos
      </p>

      <AvailabilityCalendar
        farmhouseId={fh.id}
        bookingHorizonDays={fh.bookingHorizonDays}
        timezone={fh.timezone}
        slug={fh.slug}
      />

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
              {fh.bathrooms === 1 ? '' : 's'}
              {fh.beds > 0 ? ` · ${fh.beds} bed${fh.beds === 1 ? '' : 's'}` : ''} · Check-in{' '}
              {fh.checkInTime} / Check-out {fh.checkOutTime}
            </p>
          </div>

          {/* Tags */}
          {(fh.bestFor?.length || fh.seasonalTag || propertyTypeLabel) && (
            <div className="flex flex-wrap items-center gap-2">
              {propertyTypeLabel && (
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  {propertyTypeLabel}
                </span>
              )}
              {fh.seasonalTag && (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                  {fh.seasonalTag}
                </span>
              )}
              {fh.bestFor?.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-border bg-cream px-3 py-1 text-xs font-medium text-ink-muted"
                >
                  Best for {tag}
                </span>
              ))}
            </div>
          )}

          {fh.highlights && fh.highlights.length > 0 && (
            <section className="rounded-lg border border-border bg-surface p-5">
              <h2 className="font-serif text-xl font-semibold text-ink">
                Why guests love this place
              </h2>
              <ul className="mt-3 space-y-2">
                {fh.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-ink-muted">
                    <span className="mt-0.5 text-primary">★</span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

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

          {food && (food.cookAvailable || food.mealPackages?.length || food.notes) && (
            <section className="rounded-lg border border-border bg-surface p-5">
              <h2 className="font-serif text-xl font-semibold text-ink">Food</h2>
              <ul className="mt-3 space-y-1.5 text-sm text-ink-muted">
                {food.cookAvailable && <li>• Cook available on-site</li>}
                {food.vegOnly && <li>• Veg-only kitchen</li>}
                {food.outsideFoodAllowed === false && <li>• Outside food not allowed</li>}
                {food.outsideFoodAllowed === true && <li>• Outside food allowed</li>}
              </ul>
              {food.mealPackages && food.mealPackages.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {food.mealPackages.map((m, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-3 rounded-md border border-border bg-cream/60 px-3 py-2 text-sm"
                    >
                      <div>
                        <p className="font-medium text-ink">{m.name}</p>
                        {m.description && (
                          <p className="text-xs text-ink-muted">{m.description}</p>
                        )}
                      </div>
                      {m.pricePaise != null && (
                        <span className="shrink-0 font-semibold text-primary">
                          ₹{(m.pricePaise / 100).toLocaleString('en-IN')}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {food.notes && <p className="mt-3 text-sm text-ink-muted">{food.notes}</p>}
            </section>
          )}

          {host && (host.name || host.responseTime) && (
            <section className="rounded-lg border border-border bg-surface p-5">
              <h2 className="font-serif text-xl font-semibold text-ink">Your host</h2>
              <div className="mt-3 flex items-center gap-3">
                {host.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={host.photoUrl}
                    alt={host.name ?? 'Host'}
                    className="h-12 w-12 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 font-serif text-lg font-bold text-primary">
                    {(host.name ?? 'H').charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="font-semibold text-ink">{host.name ?? 'Host'}</p>
                  <p className="text-xs text-ink-muted">
                    {[host.role, host.responseTime, host.languages?.join(', ')]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
            </section>
          )}

          <section className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold text-ink">Location</h2>
            <div className="mt-3 overflow-hidden rounded-lg border border-border">
              <iframe
                title={`Map — ${fh.name}`}
                src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`}
                className="h-64 w-full"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
            {loc?.nearbyPlaces && loc.nearbyPlaces.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Nearby
                </p>
                <ul className="mt-1.5 flex flex-wrap gap-2">
                  {loc.nearbyPlaces.map((p, i) => (
                    <li
                      key={i}
                      className="rounded-full border border-border bg-cream px-3 py-1 text-xs text-ink-muted"
                    >
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {loc?.directionsNote && (
              <p className="mt-3 text-sm text-ink-muted">🧭 {loc.directionsNote}</p>
            )}
            {loc?.lastMilesNote && (
              <p className="mt-1 text-sm text-ink-muted">🚗 {loc.lastMilesNote}</p>
            )}
          </section>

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

          {fh.faqs && fh.faqs.length > 0 && (
            <section className="rounded-lg border border-border bg-surface p-5">
              <h2 className="font-serif text-xl font-semibold text-ink">
                Frequently asked questions
              </h2>
              <div className="mt-3 divide-y divide-border">
                {fh.faqs.map((f, i) => (
                  <details key={i} className="group py-2.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
                      {f.question}
                      <span className="ml-3 text-ink-muted transition-transform group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <p className="mt-2 text-sm text-ink-muted">{f.answer}</p>
                  </details>
                ))}
              </div>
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
            dayUseSlots={fh.dayUseSlots}
            initialCheckIn={sp.check_in}
            initialCheckOut={sp.check_out}
            initialGuests={sp.guests ? Number(sp.guests) : undefined}
            initialStayKind={sp.stay === 'DAY_USE' ? 'DAY_USE' : undefined}
            initialSlotId={sp.slot}
          />
          <p className="mt-3 text-center text-xs text-ink-muted">
            For any questions about your booking, contact Roamio Farmstay support.
          </p>
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mt-14 rounded-2xl bg-cream px-5 py-10 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                <Leaf className="h-3.5 w-3.5 text-sage" />
                Private Retreats Near You
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink">
                Similar Farmhouses
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
                More stays in {fh.city ?? 'the area'} guests love — swipe or drag to explore.
              </p>
            </div>
            <Link
              href="/search"
              className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-surface px-5 py-2 text-xs font-semibold text-primary shadow-xs transition-all duration-250 hover:-translate-y-0.5 hover:border-primary hover:bg-primary hover:text-white"
            >
              Explore all stays &rarr;
            </Link>
          </div>

          <DragScroll className={`mt-8 ${similar.length === 1 ? 'justify-center' : ''}`}>
            {similar.map((s) => (
              <div
                key={s.id}
                className={
                  similar.length === 1
                    ? 'w-full max-w-xl shrink-0 snap-start sm:w-[480px]'
                    : 'w-[68vw] max-w-[300px] shrink-0 snap-start sm:w-[320px]'
                }
              >
                <FarmhousePhotoCard
                  farmhouse={s}
                  checkIn={simIn}
                  checkOut={simOut}
                  guests={2}
                />
              </div>
            ))}
          </DragScroll>
        </section>
      )}
    </div>
  );
}
