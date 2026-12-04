import Image from 'next/image';
import Link from 'next/link';
import {
  CheckCircle2,
  Flame,
  Leaf,
  Quote,
  ShieldCheck,
  Sparkles,
  SunMedium,
  Trees,
} from 'lucide-react';
import { HeroSection } from '@/components/home/HeroSection';
import { FarmhousePhotoCard } from '@/components/search/FarmhousePhotoCard';
import { SearchBar } from '@/components/search/SearchBar';
import { RevealOnScroll } from '@/components/ui/RevealOnScroll';
import { webApi } from '@/lib/apiClient';
import { addDaysIso, getTodayIsoInTimezone } from '@/lib/format';
import {
  CURATED_COLLECTIONS,
  GUEST_STORIES,
  POPULAR_DESTINATIONS,
} from '@/lib/mediaFallback';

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
      limit: 6,
    });
    featured = res.data;
  } catch {
    featured = [];
  }

  return (
    <div>
      {/* 1. Cinematic Video Hero */}
      <HeroSection />

      {/* 2. Floating Booking Bar (Warm Ivory transition) */}
      <div className="bg-cream pb-8 pt-2">
        <section
          id="booking"
          aria-label="Check farmhouse availability"
          className="relative z-20 mx-auto -mt-4 max-w-6xl px-4 sm:px-6 lg:-mt-14"
        >
          <div className="rounded-2xl border border-sage/40 bg-surface p-2 shadow-xl">
            <SearchBar />
          </div>
        </section>
      </div>

      {/* 3. Signature Farmhouses — Warm Ivory (#F7F6F0) */}
      <section id="farmhouses" className="scroll-mt-20 bg-cream py-16 sm:py-20">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                <Leaf className="h-3.5 w-3.5 text-sage" />
                Private Retreats Near You
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                Signature Farmhouses
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
                Handpicked nature sanctuaries with unshared plunge pools, verified caretakers,
                and live date locking.
              </p>
            </div>
            <Link
              href="/search"
              className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-surface px-5 py-2 text-xs font-semibold text-primary shadow-xs transition-all duration-250 hover:-translate-y-0.5 hover:border-primary hover:bg-primary hover:text-white"
            >
              Explore all stays &rarr;
            </Link>
          </div>

          {featured.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-border bg-surface p-8 text-center shadow-xs">
              <p className="font-serif text-lg font-semibold text-ink">
                Ready to plan your countryside escape?
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                Use the booking bar above to check live availability across all farmhouses.
              </p>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((fh) => (
                <FarmhousePhotoCard
                  key={fh.id}
                  farmhouse={fh}
                  checkIn={checkIn}
                  checkOut={checkOut}
                  guests={2}
                />
              ))}
            </div>
          )}
        </RevealOnScroll>
      </section>

      {/* 4. The Romeo Collective — Light Sage (#EDF2E9) */}
      <section className="bg-sage-light py-16 sm:py-20">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              The Romeo Collective
            </p>
            <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              Curated by Mood &amp; Gathering
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
              Whether you are escaping for two quiet nights or hosting an intimate family reunion
              under the canopy.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CURATED_COLLECTIONS.map((col) => (
              <Link
                key={col.id}
                href={col.href}
                className="group relative flex h-80 flex-col justify-end overflow-hidden rounded-2xl bg-[#234735] p-5 text-[#F7F6F0] shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
              >
                <Image
                  src={col.image}
                  alt={col.title}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B3829]/95 via-[#234735]/35 to-transparent"
                />
                <span className="relative z-10 mb-2 w-fit rounded-full bg-sage-light/95 px-3 py-0.5 text-[11px] font-semibold text-primary">
                  {col.badge}
                </span>
                <h3 className="relative z-10 font-serif text-xl font-bold text-white">
                  {col.title}
                </h3>
                <p className="relative z-10 mt-1 text-xs leading-relaxed text-[#EDF2E9]/90">
                  {col.subtitle}
                </p>
              </Link>
            ))}
          </div>
        </RevealOnScroll>
      </section>

      {/* 5. Popular Destinations — Clean White (#FFFFFF) */}
      <section className="bg-surface py-16 sm:py-20">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                Destinations
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                Explore Countryside Getaways
              </h2>
            </div>
            <Link href="/search" className="text-sm font-semibold text-primary hover:underline">
              View all locations &rarr;
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {POPULAR_DESTINATIONS.map((dest) => (
              <Link
                key={dest.city}
                href={`/search?location=${encodeURIComponent(dest.city)}&check_in=${checkIn}&check_out=${checkOut}&guests=2`}
                className="group overflow-hidden rounded-2xl border border-border bg-cream/60 shadow-xs transition-all duration-250 hover:-translate-y-1 hover:border-sage hover:shadow-md"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#234735]">
                  <Image
                    src={dest.image}
                    alt={`Farmhouses in ${dest.city}`}
                    fill
                    sizes="(max-width: 640px) 50vw, 180px"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-3.5">
                  <h3 className="font-serif text-base font-bold text-ink group-hover:text-primary">
                    {dest.city}
                  </h3>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink-muted">
                    {dest.tagline}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </RevealOnScroll>
      </section>

      {/* 6. Atmosphere Gallery (Asymmetric Editorial Layout) — Warm Ivory (#F7F6F0) */}
      <section id="gallery" className="scroll-mt-20 bg-cream py-16 sm:py-20">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Atmosphere
            </p>
            <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              Designed for Slow Living
            </h2>
            <p className="mt-2 text-sm text-ink-muted sm:text-base">
              Natural stone, seasoned teakwood, and unhurried mornings surrounded by greenery.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="group relative flex min-h-[320px] flex-col justify-end overflow-hidden rounded-2xl bg-[#234735] p-6 text-white shadow-sm lg:col-span-7 lg:min-h-[400px]">
              <Image
                src="/assets/images/farm-living-deck.jpg"
                alt="Open-air timber deck overlooking misty jungle valley"
                fill
                sizes="(max-width: 1024px) 100vw, 58vw"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B3829]/90 via-[#234735]/25 to-transparent"
              />
              <span className="relative z-10 mb-2 w-fit rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium text-[#EDF2E9] backdrop-blur-xs">
                Open-Air Architecture
              </span>
              <h3 className="relative z-10 font-serif text-2xl font-bold">
                Mist &amp; Jungle Canopy
              </h3>
              <p className="relative z-10 mt-1 max-w-md text-xs leading-relaxed text-[#EDF2E9]/90 sm:text-sm">
                Private timber decks opening directly onto lush valley greenery.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
              <div className="group relative flex min-h-[190px] flex-col justify-end overflow-hidden rounded-2xl bg-[#234735] p-5 text-white shadow-sm">
                <Image
                  src="/assets/images/farm-pool-villa.jpg"
                  alt="Sunlit private infinity plunge pool surrounded by tropical palms"
                  fill
                  sizes="(max-width: 1024px) 50vw, 40vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B3829]/90 via-[#234735]/25 to-transparent"
                />
                <h3 className="relative z-10 font-serif text-xl font-bold">Sunlit Pool Mornings</h3>
                <p className="relative z-10 mt-1 text-xs text-[#EDF2E9]/90">
                  Unshared courtyard plunge pools for unhurried days.
                </p>
              </div>

              <div className="group relative flex min-h-[190px] flex-col justify-end overflow-hidden rounded-2xl bg-[#234735] p-5 text-white shadow-sm">
                <Image
                  src="/assets/images/farm-bonfire-evening.jpg"
                  alt="Lantern-lit courtyard with sunken stone bonfire lounge"
                  fill
                  sizes="(max-width: 1024px) 50vw, 40vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B3829]/90 via-[#234735]/25 to-transparent"
                />
                <h3 className="relative z-10 font-serif text-xl font-bold">
                  Tranquil Dusk Courtyards
                </h3>
                <p className="relative z-10 mt-1 text-xs text-[#EDF2E9]/90">
                  Lantern-lit gardens, stone fire-pits, and starlit dinners.
                </p>
              </div>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* 7. Curated Experiences — Deep Forest Green (#234735) */}
      <section id="experiences" className="scroll-mt-20 bg-primary py-16 text-white sm:py-20">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sage">
                Experiences
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Curated Stays, Zero Guesswork
              </h2>
            </div>
            <Link href="#booking" className="btn-book-now">
              <span className="btn-book-now-inner min-h-[42px] border border-sage/40 px-5 py-2 text-xs">
                Plan Your Stay
              </span>
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
            <div className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-6 transition hover:bg-white/10">
              <SunMedium className="h-6 w-6 text-sage" />
              <h3 className="font-serif text-xl font-semibold text-white">Pool-Side Breakfasts</h3>
              <p className="text-sm leading-relaxed text-[#EDF2E9]/85">
                Start slow with local farm-fresh spreads served right beside your private pool.
              </p>
            </div>
            <div className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-6 transition hover:bg-white/10">
              <Flame className="h-6 w-6 text-sage" />
              <h3 className="font-serif text-xl font-semibold text-white">Evening Bonfires</h3>
              <p className="text-sm leading-relaxed text-[#EDF2E9]/85">
                Cozy outdoor fire-pits for acoustic nights and unhurried conversations.
              </p>
            </div>
            <div className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-6 transition hover:bg-white/10">
              <Trees className="h-6 w-6 text-sage" />
              <h3 className="font-serif text-xl font-semibold text-white">Pet-Friendly Lawns</h3>
              <p className="text-sm leading-relaxed text-[#EDF2E9]/85">
                Walled private estates where your pets can roam freely and safely.
              </p>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* 8. Guest Stories — Light Sage (#EDF2E9) */}
      <section className="bg-sage-light py-16 sm:py-20">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Guest Stories
          </p>
          <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Loved by Slow-Living Travellers
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {GUEST_STORIES.map((story) => (
              <blockquote
                key={story.author}
                className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <Quote className="h-5 w-5 text-sage" />
                  <p className="mt-3 text-sm leading-relaxed text-ink">
                    &ldquo;{story.quote}&rdquo;
                  </p>
                </div>
                <footer className="mt-5 border-t border-border pt-3 text-xs">
                  <p className="font-semibold text-ink">{story.author}</p>
                  <p className="text-ink-muted">{story.stay}</p>
                </footer>
              </blockquote>
            ))}
          </div>
        </RevealOnScroll>
      </section>

      {/* 9. The Romeo Promise (Trust Strip) — White (#FFFFFF) */}
      <section className="bg-surface py-14 sm:py-16">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-6 rounded-2xl border border-border bg-cream/60 p-6 sm:grid-cols-3 sm:p-8">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage-light text-primary">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-serif text-base font-semibold text-ink">No Double Bookings</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Every hold is atomically locked on the server during checkout.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage-light text-primary">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-serif text-base font-semibold text-ink">All-In Pricing</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  See nightly rates, extra guest fees, discounts, and GST before paying.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage-light text-primary">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-serif text-base font-semibold text-ink">Guest Checkout</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Verify your mobile via 6-digit OTP—no account required upfront.
                </p>
              </div>
            </div>
          </div>
        </RevealOnScroll>
      </section>
    </div>
  );
}
