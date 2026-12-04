'use client';

import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

export interface HeroContentConfig {
  eyebrow: string;
  headline: string;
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
}

export const DEFAULT_HERO_CONFIG: HeroContentConfig = {
  eyebrow: 'BALI-STYLE FARM RETREAT',
  headline: 'Book Your Farm for a Relaxing Stay',
  subtext:
    'Wake up to mist, jungle views and warm tranquil evenings. Private farmhouses, peaceful pool-side mornings, and stays made for slow living.',
  primaryCtaLabel: 'Book Now',
  primaryCtaHref: '#booking',
  secondaryCtaLabel: 'Explore Farmhouses',
  secondaryCtaHref: '#farmhouses',
  trustStrip: 'Free cancellation • Private pool • Pet friendly',
  videoSrc: '/assets/video/hero_video.mp4',
  portraitVideoSrc: '/assets/video/hero_video_mobile.mp4',
};

interface HeroSectionProps {
  config?: HeroContentConfig;
}

export function HeroSection({ config = DEFAULT_HERO_CONFIG }: HeroSectionProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [textVisible, setTextVisible] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [activeVideoSrc, setActiveVideoSrc] = useState<string | null>(null);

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
        setTextVisible(true);
        setHasEnded(true);
      }
    };

    void attemptPlay();
  }, [activeVideoSrc]);

  const revealContent = () => {
    const video = videoRef.current;
    if (video && !video.paused) {
      video.pause();
    }
    setHasEnded(true);
    setTextVisible(true);
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || hasEnded) return;
    if (
      Number.isFinite(video.duration) &&
      video.duration > 0 &&
      video.currentTime >= video.duration - 0.08
    ) {
      revealContent();
    }
  };

  const handleReplay = () => {
    const video = videoRef.current;
    if (!video) return;
    setTextVisible(false);
    setHasEnded(false);
    setVideoFailed(false);
    video.currentTime = 0;
    void video.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setTextVisible(true);
      setHasEnded(true);
    });
  };

  const revealClass = (delayMs: number) => ({
    className: `transition-all duration-700 ease-out ${
      textVisible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0'
    }`,
    style: { transitionDelay: textVisible ? `${delayMs}ms` : '0ms' },
  });

  const eyebrowAnim = revealClass(0);
  const headlineAnim = revealClass(120);
  const subtextAnim = revealClass(240);
  const ctaAnim = revealClass(360);
  const trustAnim = revealClass(480);

  return (
    <section
      aria-label="Romeo Farmstay Hero"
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

      {/* Full-Viewport Hero Video Layer */}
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
            onEnded={revealContent}
            onTimeUpdate={handleTimeUpdate}
            onError={() => {
              setVideoFailed(true);
              setTextVisible(true);
              setHasEnded(true);
            }}
            className="h-full w-full object-cover object-center"
          />
        </div>
      )}

      {/* Subtle Forest Gradient Overlay (only appears when text reveals at end of video) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-[#13261C]/92 via-[#234735]/55 to-[#1B3829]/30 transition-opacity duration-700 ${
          textVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* End-of-Video Staggered Text Reveal */}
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
            {config.headline}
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

      {/* Replay Button (shown only after video ends; no Skip button) */}
      {!videoFailed && hasEnded && (
        <div className="absolute bottom-5 right-4 z-20 sm:bottom-8 sm:right-6">
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay intro video"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#8FAE91]/40 bg-[#234735]/80 px-4 py-2 text-xs font-medium text-[#F7F6F0] backdrop-blur-md transition-all duration-250 hover:border-sage hover:bg-[#234735]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-sage" />
          </button>
        </div>
      )}
    </section>
  );
}
