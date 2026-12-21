import Image from 'next/image';
import Link from 'next/link';
import {
  CheckCircle2,
  Leaf,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { HeroSection } from '@/components/home/HeroSection';
import { PlacesSlider } from '@/components/home/PlacesSlider';
import { GuestStoriesMarquee } from '@/components/home/GuestStoriesMarquee';
import { ScrollGallery } from '@/components/home/ScrollGallery';
import { DragScroll } from '@/components/ui/DragScroll';
import { FarmhousePhotoCard } from '@/components/search/FarmhousePhotoCard';
import { SearchBar } from '@/components/search/SearchBar';
import { RevealOnScroll } from '@/components/ui/RevealOnScroll';
import { webApi } from '@/lib/apiClient';
import { addDaysIso, getTodayIsoInTimezone } from '@/lib/format';
import { DEFAULT_WEBSITE_CONTENT, type WebsiteContent } from '@romeo/shared';

export const revalidate = 120;

export default async function HomePage() {
  const today = getTodayIsoInTimezone('Asia/Kolkata');

  let content: WebsiteContent = DEFAULT_WEBSITE_CONTENT;
  try {
    const res = await webApi.getPublicContent();
    content = res.data;
  } catch {
    // keep defaults
  }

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

  // Next weekend (Sat → Mon) for the "Available This Weekend" rail
  const [wy, wm, wd] = today.split('-').map(Number);
  const todayUtc = new Date(Date.UTC(wy, wm - 1, wd));
  const daysToSaturday = (6 - todayUtc.getUTCDay() + 7) % 7;
  const weekendCheckIn = addDaysIso(today, daysToSaturday);
  const weekendCheckOut = addDaysIso(weekendCheckIn, 2);

  let weekendStays: typeof featured = [];
  try {
    const res = await webApi.searchFarmhouses({
      check_in: weekendCheckIn,
      check_out: weekendCheckOut,
      guests: 2,
      page: 1,
      limit: 8,
    });
    weekendStays = res.data;
  } catch {
    weekendStays = [];
  }

  return (
    <div>
      {/* 1. Cinematic Video Hero */}
      <HeroSection config={content.hero} />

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
                {content.signature.eyebrow}
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                {content.signature.title}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
                {content.signature.subtitle}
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
            <DragScroll className="mt-8">
              {featured.map((fh) => (
                <div key={fh.id} className="w-[280px] shrink-0 snap-start sm:w-[340px]">
                  <FarmhousePhotoCard
                    farmhouse={fh}
                    checkIn={checkIn}
                    checkOut={checkOut}
                    guests={2}
                  />
                </div>
              ))}
            </DragScroll>
          )}
        </RevealOnScroll>
      </section>

      {/* 4. The Roamio Collective — Light Sage (#EDF2E9) */}
      <section className="bg-sage-light pb-10 pt-14 sm:pb-16 sm:pt-16 lg:pb-20 lg:pt-20">
        <ScrollGallery
          items={content.collective.items}
          header={
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                {content.collective.eyebrow}
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                {content.collective.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                {content.collective.subtitle}
              </p>
            </div>
          }
        />
      </section>

      {/* 5. Popular Destinations — Clean White (#FFFFFF) */}
      <section className="bg-surface py-16 sm:py-20">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                {content.destinations.eyebrow}
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                {content.destinations.title}
              </h2>
            </div>
            <Link href="/search" className="text-sm font-semibold text-primary hover:underline">
              View all locations &rarr;
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {content.destinations.items.map((dest) => (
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

      {/* 6. Places Near Chhatrapati Sambhajinagar — full-screen slider */}
      <PlacesSlider />

      {/* 6b. Available This Weekend — Warm Ivory (#F7F6F0) */}
      <section className="scroll-mt-20 bg-cream py-14 sm:py-16">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                <Sparkles className="h-3.5 w-3.5 text-sage" />
                {weekendCheckIn.split('-').reverse().join('-')} → {weekendCheckOut.split('-').reverse().join('-')}
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                {content.weekend.title}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
                {content.weekend.subtitle}
              </p>
            </div>
            <Link
              href={`/search?check_in=${weekendCheckIn}&check_out=${weekendCheckOut}&guests=2`}
              className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-surface px-5 py-2 text-xs font-semibold text-primary shadow-xs transition-all duration-250 hover:-translate-y-0.5 hover:border-primary hover:bg-primary hover:text-white"
            >
              {content.weekend.buttonLabel} &rarr;
            </Link>
          </div>

          {weekendStays.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-border bg-surface p-8 text-center shadow-xs">
              <p className="font-serif text-lg font-semibold text-ink">
                This weekend is fully booked — but the next one is calling.
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                Use the booking bar above to check availability for your preferred dates.
              </p>
            </div>
          ) : (
            <DragScroll className="mt-8">
              {weekendStays.map((fh) => (
                <div key={fh.id} className="w-[280px] shrink-0 snap-start sm:w-[340px]">
                  <FarmhousePhotoCard
                    farmhouse={fh}
                    checkIn={weekendCheckIn}
                    checkOut={weekendCheckOut}
                    guests={2}
                  />
                </div>
              ))}
            </DragScroll>
          )}
        </RevealOnScroll>
      </section>

      {/* 7. Guest Stories — Light Sage (#EDF2E9) */}
      <section id="guest-stories" className="scroll-mt-20 bg-sage-light py-16 sm:py-20">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            {content.guestStories.eyebrow}
          </p>
          <h2 className="mt-1.5 font-serif text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            {content.guestStories.title}
          </h2>
          <p className="mt-2 text-sm text-ink-muted">{content.guestStories.subtitle}</p>
          <GuestStoriesMarquee stories={content.guestStories.items} />
        </RevealOnScroll>
      </section>

      {/* 9. The Roamio Promise (Trust Strip) — White (#FFFFFF) */}
      <section className="bg-surface py-14 sm:py-16">
        <RevealOnScroll className="mx-auto max-w-6xl px-4 sm:px-6">
          <div
            className={`grid grid-cols-1 gap-6 rounded-2xl border border-border bg-cream/60 p-6 sm:p-8 ${
              content.trust.items.length === 3
                ? 'sm:grid-cols-3'
                : content.trust.items.length === 2
                  ? 'sm:grid-cols-2'
                  : ''
            }`}
          >
            {content.trust.items.map((item, i) => {
              const icons = [ShieldCheck, CheckCircle2, Sparkles];
              const Icon = icons[i % icons.length];
              return (
                <div key={item.title} className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage-light text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-semibold text-ink">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </RevealOnScroll>
      </section>
    </div>
  );
}
