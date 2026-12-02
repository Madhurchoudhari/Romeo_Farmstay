import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveQuotePanel } from '@/components/farmhouse/LiveQuotePanel';
import { webApi } from '@/lib/apiClient';
import { addDaysIso, getTodayIsoInTimezone } from '@/lib/format';

interface DetailPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ check_in?: string; check_out?: string; guests?: string }>;
}

async function resolveFarmhouseBySlug(slug: string) {
  const today = getTodayIsoInTimezone('Asia/Kolkata');
  const res = await webApi.searchFarmhouses({
    check_in: addDaysIso(today, 2),
    check_out: addDaysIso(today, 4),
    guests: 1,
    page: 1,
    limit: 100,
  });
  return res.data.find((f) => f.slug === slug) ?? null;
}

export async function generateMetadata({ params }: DetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const fh = await resolveFarmhouseBySlug(slug).catch(() => null);
  if (!fh) return { title: 'Farmhouse Not Found' };

  return {
    title: fh.name,
    description: `Book ${fh.name} in ${fh.city ?? 'India'} for up to ${fh.maxGuests} guests with live availability and transparent INR pricing.`,
    openGraph: {
      title: `${fh.name} | Romeo Farmstay`,
      description: `Private farmhouse stay in ${fh.city ?? 'India'} — ${fh.bookingMode === 'INSTANT' ? 'Instant Booking' : 'Request to Book'}.`,
      type: 'website',
    },
  };
}

export default async function FarmhouseDetailPage({ params, searchParams }: DetailPageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const fh = await resolveFarmhouseBySlug(slug).catch(() => null);
  if (!fh) notFound();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LodgingBusiness',
    name: fh.name,
    address: {
      '@type': 'PostalAddress',
      addressLocality: fh.city ?? undefined,
      addressRegion: fh.state ?? undefined,
      addressCountry: 'IN',
    },
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-24 sm:pb-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="h-56 w-full rounded-lg bg-gradient-to-br from-primary to-primary-hover p-6 text-primary-foreground sm:h-80">
        <span className="rounded-full bg-black/30 px-3 py-1 text-xs">
          {fh.city ?? 'India'} · {fh.state ?? ''}
        </span>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div>
            <h1 className="font-serif text-3xl font-bold text-ink">{fh.name}</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Up to {fh.maxGuests} guests
              {fh.allowExtraGuests ? ` (+${fh.extraGuestLimit} extra guests allowed)` : ''} ·
              Min stay {fh.minNights} night{fh.minNights > 1 ? 's' : ''}
            </p>
          </div>

          <section className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold text-ink">House Rules &amp; Booking Mode</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
              <li>
                Booking mode:{' '}
                <strong className="text-ink">
                  {fh.bookingMode === 'INSTANT' ? 'Instant Booking' : 'Request to Book'}
                </strong>
              </li>
              <li>Minimum nights: {fh.minNights} · Maximum nights: {fh.maxNights}</li>
              <li>Check-in inclusive, check-out exclusive (local farmhouse time).</li>
            </ul>
          </section>

          <section className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold text-ink">Verified Stay Reviews</h2>
            <p className="mt-2 text-sm text-ink-muted">
              Verified stay reviews will appear here once guests complete their stays.
            </p>
          </section>
        </div>

        <div>
          <LiveQuotePanel
            farmhouse={fh}
            initialCheckIn={sp.check_in}
            initialCheckOut={sp.check_out}
            initialGuests={sp.guests ? Number(sp.guests) : undefined}
          />
        </div>
      </div>
    </div>
  );
}
