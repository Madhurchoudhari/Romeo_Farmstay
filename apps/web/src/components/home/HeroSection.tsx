'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import type { WebsiteHeroSlide } from '@romeo/shared';

export interface HeroContentConfig {
  eyebrow: string;
  headline: string;
  /** Optional substring of `headline` rendered in brand green. */
  headlineAccent?: string;
  subtext: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  trustStrip: string;
  videoSrc: string;
  portraitVideoSrc: string;
  posterSrc?: string;
  lastFrameSrc?: string;
  slides?: WebsiteHeroSlide[];
}

export const DEFAULT_HERO_CONFIG: HeroContentConfig = {
  eyebrow: 'BALI-STYLE FARM RETREAT',
  headline: 'Book Your Farm for a Relaxing Stay',
  headlineAccent: 'Farm for a',
  subtext:
    'Wake up to mist, jungle views and warm tranquil evenings. Private farmhouses, peaceful pool-side mornings, and stays made for slow living.',
  primaryCtaLabel: 'Book Now',
  primaryCtaHref: '#booking',
  secondaryCtaLabel: 'Explore Farmhouses',
  secondaryCtaHref: '#farmhouses',
  trustStrip: 'Free cancellation • Private pool • Pet friendly',
  videoSrc: '/assets/video/hero_video.mp4',
  portraitVideoSrc: '/assets/video/hero_video_mobile.mp4',
  slides: [],
};

interface HeroSectionProps {
  config?: HeroContentConfig;
}

type HeroPhase = 'video' | 'end' | 'promo';

/** Delay after the intro text reveals before promo slides begin. */
const SLIDE_START_DELAY_MS = 3000;
/** How long each promo slide stays before the next one animates in. */
const SLIDE_DURATION_MS = 4000;

export function HeroSection({ config = DEFAULT_HERO_CONFIG }: HeroSectionProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const slides = config.slides ?? [];
  const hasSlides = slides.length > 0;

  const [phase, setPhase] = useState<HeroPhase>('video');
  const [slideIndex, setSlideIndex] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [activeVideoSrc, setActiveVideoSrc] = useState<string | null>(null);

  const textVisible = phase === 'end';
  const inPromo = phase === 'promo' && hasSlides;

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 767px)');
    const syncScreen = () => {
      setActiveVideoSrc(mobileQuery.matches ? config.portraitVideoSrc : config.videoSrc);
    };
    syncScreen();
    mobileQuery.addEventListener('change', syncScreen);
    return () => mobileQuery.removeEventListener('change', syncScreen);
  }, [config.portraitVideoSrc, config.videoSrc]);

  useEffect(() => {
    if (!activeVideoSrc) return;
    const video = videoRef.current;
    if (!video) return;

    const attemptPlay = async () => {
      try {
        await video.play();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setPhase('end');
      }
    };

    void attemptPlay();
  }, [activeVideoSrc]);

  // After the intro text has been visible for SLIDE_START_DELAY_MS,
  // begin rotating through the admin-configured promo slides.
  useEffect(() => {
    if (phase !== 'end' || !hasSlides) return;
    const t = setTimeout(() => setPhase('promo'), SLIDE_START_DELAY_MS);
    return () => clearTimeout(t);
  }, [phase, hasSlides]);

  // Promo slides auto-advance; after the last slide the hero returns to the
  // frozen video last frame + intro text, then the cycle repeats.
  useEffect(() => {
    if (!inPromo) return;
    const t = setInterval(() => {
      setSlideIndex((i) => i + 1);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(t);
  }, [inPromo]);

  useEffect(() => {
    if (inPromo && slideIndex >= slides.length) {
      setSlideIndex(0);
      setPhase('end');
    }
  }, [inPromo, slideIndex, slides.length]);

  const finishVideo = () => {
    const video = videoRef.current;
    if (video && !video.paused) {
      video.pause();
    }
    setPhase('end');
    setSlideIndex(0);
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || phase !== 'video') return;
    if (
      Number.isFinite(video.duration) &&
      video.duration > 0 &&
      video.currentTime >= video.duration - 0.08
    ) {
      finishVideo();
    }
  };

  const revealClass = (delayMs: number) => ({
    className: `transition-all duration-700 ease-out ${
      textVisible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0'
    }`,
    style: { transitionDelay: textVisible ? `${delayMs}ms` : '0ms' },
  });

  const accent = config.headlineAccent;
  const accentIdx = accent ? config.headline.indexOf(accent) : -1;

  const eyebrowAnim = revealClass(0);
  const headlineAnim = revealClass(120);
  const subtextAnim = revealClass(240);
  const ctaAnim = revealClass(360);
  const trustAnim = revealClass(480);

  const promoSlide = slides[Math.min(slideIndex, slides.length - 1)];

  return (
    <section
      aria-label="Roamio Farmstay Hero"
      className="relative flex min-h-[100svh] w-full flex-col justify-end overflow-hidden bg-[#13261C] text-[#F7F6F0] md:justify-center"
      style={{
        paddingTop: 'max(4.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(2.5rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Background Last-Frame / Forest Fallback */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#1B3829] via-[#13261C] to-[#234735]"
        style={
          config.lastFrameSrc
            ? {
                backgroundImage: `url(${config.lastFrameSrc})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
      />

      {/* Full-Viewport Hero Video Layer — stays mounted so the paused last frame remains visible */}
      {!videoFailed && activeVideoSrc && (
        <div className="absolute inset-0 bg-[#13261C]">
          <video
            key={activeVideoSrc}
            ref={videoRef}
            src={activeVideoSrc}
            autoPlay
            muted
            playsInline
            preload="auto"
            poster={config.posterSrc}
            onEnded={finishVideo}
            onTimeUpdate={handleTimeUpdate}
            onError={() => {
              setVideoFailed(true);
              setPhase('end');
            }}
            className="h-full w-full object-cover object-center"
          />
        </div>
      )}

      {/* Promo / Deal Slides — auto-rotate after the intro text, loop forever */}
      {inPromo && promoSlide && (
        <div className="absolute inset-0">
          {slides.map((slide, i) => (
            <div
              key={slide.title + i}
              aria-hidden={i !== slideIndex}
              className={`absolute inset-0 transition-opacity duration-1000 ${
                i === slideIndex ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              <Image
                src={slide.image}
                alt={slide.title}
                fill
                sizes="100vw"
                priority={i === 0}
                className={`object-cover transition-transform duration-[8000ms] ease-out ${
                  i === slideIndex ? 'scale-105' : 'scale-100'
                }`}
              />
            </div>
          ))}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#13261C]/92 via-[#13261C]/40 to-[#13261C]/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#13261C]/70 via-transparent to-transparent"
          />

          {/* Slide text + CTA */}
          <div className="relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-end px-4 pb-24 sm:px-6 md:justify-center md:pb-0">
            <div className="max-w-2xl">
              {promoSlide.badge && (
                <p className="inline-flex items-center gap-1.5 rounded-full border border-[#8FAE91]/50 bg-[#234735]/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-sage backdrop-blur-sm">
                  {promoSlide.badge}
                </p>
              )}
              <h2 className="mt-4 font-serif text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
                {promoSlide.title}
              </h2>
              {promoSlide.subtitle && (
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#F7F6F0]/90 sm:text-base">
                  {promoSlide.subtitle}
                </p>
              )}
              {promoSlide.ctaLabel && promoSlide.ctaHref && (
                <a
                  href={promoSlide.ctaHref}
                  className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#4E8F46] px-7 py-3 text-sm font-semibold text-white shadow-lg transition-all duration-250 hover:-translate-y-0.5 hover:bg-[#5da357]"
                >
                  {promoSlide.ctaLabel}
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Subtle Forest Gradient Overlay */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-[#13261C]/92 via-[#234735]/55 to-[#1B3829]/30 transition-opacity duration-700 ${
          textVisible || inPromo ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* End-of-Video Staggered Text Reveal (video stays frozen on its last frame) */}
      <div
        aria-hidden={!textVisible}
        className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-8 pt-12 sm:px-6 lg:pb-16"
      >
        <div className="max-w-3xl">
          <p
            className={`text-xs font-semibold uppercase tracking-[0.22em] text-sage sm:text-sm ${eyebrowAnim.className}`}
            style={eyebrowAnim.style}
          >
            {config.eyebrow}
          </p>

          <h1
            className={`mt-3 font-serif font-bold leading-[1.08] tracking-tight text-white ${headlineAnim.className}`}
            style={{
              fontSize: 'clamp(2.1rem, 5vw, 4.5rem)',
              ...headlineAnim.style,
            }}
          >
            {accentIdx >= 0 ? (
              <>
                {config.headline.slice(0, accentIdx)}
                <span className="text-white">{accent}</span>
                {config.headline.slice(accentIdx + (accent?.length ?? 0))}
              </>
            ) : (
              config.headline
            )}
          </h1>

          <p
            className={`mt-4 max-w-2xl text-sm leading-relaxed text-[#F7F6F0]/90 sm:text-base md:text-lg ${subtextAnim.className}`}
            style={subtextAnim.style}
          >
            {config.subtext}
          </p>

          <div
            className={`mt-7 flex flex-wrap items-center gap-3 sm:gap-4 ${ctaAnim.className}`}
            style={ctaAnim.style}
          >
            <a
              href={config.primaryCtaHref}
              tabIndex={textVisible ? 0 : -1}
              className="btn-book-now"
            >
              <span className="btn-book-now-inner min-h-[46px] px-7 py-2.5 text-sm">
                {config.primaryCtaLabel}
              </span>
            </a>

            <a
              href={config.secondaryCtaHref}
              tabIndex={textVisible ? 0 : -1}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#8FAE91]/60 bg-[#234735]/45 px-7 py-3 text-sm font-semibold text-[#F7F6F0] backdrop-blur-sm transition-all duration-250 hover:-translate-y-0.5 hover:border-sage hover:bg-[#234735]/80"
            >
              {config.secondaryCtaLabel}
            </a>
          </div>

          <p
            className={`mt-5 text-xs font-medium tracking-wide text-[#EDF2E9]/85 sm:text-sm ${trustAnim.className}`}
            style={trustAnim.style}
          >
            {config.trustStrip}
          </p>
        </div>
      </div>
    </section>
  );
}
