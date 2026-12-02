import Link from 'next/link';
import { CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { SearchBar } from '@/components/search/SearchBar';
import { webApi } from '@/lib/apiClient';
import { addDaysIso, formatInrFromPaise, getTodayIsoInTimezone } from '@/lib/format';

export const revalidate = 120;

export default async function HomePage() {
  const today = getTodayIsoInTimezone('Asia/Kolkata');
  const checkIn = addDaysIso(today, 5);
  const checkOut = addDaysIso(today, 7);

  let featured: Awaited<ReturnType<typeof webApi.searchFarmhouses>>['data'] = [];
  try {
    const res = await webApi.searchFarmhouses({
      check_in: checkIn,
      check_out: checkOut,
      guests: 2,
      page: 1,
      limit: 3,
    });
    featured = res.data;
  } catch {
    featured = [];
  }

  return (
    <div className="space-y-12 pb-12">
      {/* Hero + Search */}
      <section className="border-b border-border bg-gradient-to-b from-primary/10 to-cream py-10 sm:py-16">
        <div className="mx-auto max-w-6xl px-4">
          <div className="max-w-2xl space-y-3">
            <span className="inline-block rounded-full bg-gold/25 px-3 py-1 text-xs font-semibold text-primary">
              Verified Private Farmhouses
            </span>
            <h1 className="font-serif text-3xl font-bold leading-tight text-primary sm:text-5xl">
              Quiet countryside escapes, booked with live certainty.
            </h1>
            <p className="text-sm text-ink-muted sm:text-base">
              Real-time availability, transparent INR pricing with zero hidden fees, and instant
              confirmation.
            </p>
          </div>

          <div className="mt-6">
            <SearchBar />
          </div>
        </div>
      </section>

      {/* Featured Farmhouses */}
      <section className="mx-auto max-w-6xl px-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-serif text-2xl font-bold text-ink">Featured Farmhouses</h2>
            <p className="text-sm text-ink-muted">
              Handpicked retreats ready for your next weekend getaway.
            </p>
          </div>
          <Link href="/search" className="text-sm font-semibold text-primary hover:underline">
            Explore all &rarr;
          </Link>
        </div>

        {featured.length === 0 ? (
          <p className="mt-4 rounded-lg border border-border bg-surface p-6 text-sm text-ink-muted">
            Use the search bar above to check live availability across all farmhouses.
          </p>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((fh) => (
              <Link
                key={fh.id}
                href={`/farmhouses/${fh.slug}?check_in=${checkIn}&check_out=${checkOut}&guests=2`}
                className="group overflow-hidden rounded-lg border border-border bg-surface shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex h-44 items-end bg-gradient-to-br from-primary/80 to-primary p-4 text-primary-foreground">
                  <span className="rounded bg-black/30 px-2 py-0.5 text-xs">
                    {fh.city ?? 'India'} · Up to {fh.maxGuests} guests
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="font-serif text-lg font-semibold text-ink group-hover:text-primary">
                    {fh.name}
                  </h3>
                  <p className="mt-1 text-xs text-ink-muted">
                    {fh.bookingMode === 'INSTANT' ? 'Instant Booking' : 'Request to Book'}
                  </p>
                  <p className="mt-3 text-sm font-bold text-primary">
                    {fh.starting_price_paise !== null
                      ? `From ${formatInrFromPaise(fh.starting_price_paise)} / night`
                      : 'View quote'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Trust Strip */}
      <section className="mx-auto max-w-6xl px-4">
        <div className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-surface p-6 sm:grid-cols-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />
            <div>
              <h3 className="font-serif text-base font-semibold text-ink">No Double Bookings</h3>
              <p className="text-xs text-ink-muted">
                Every hold is atomically locked on the server during checkout.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
            <div>
              <h3 className="font-serif text-base font-semibold text-ink">All-In Pricing</h3>
              <p className="text-xs text-ink-muted">
                See nightly rates, extra guest fees, discounts, and GST before paying.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Sparkles className="h-5 w-5 shrink-0 text-primary" />
            <div>
              <h3 className="font-serif text-base font-semibold text-ink">Guest Checkout</h3>
              <p className="text-xs text-ink-muted">
                Verify your mobile via 6-digit OTP—no account required upfront.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
