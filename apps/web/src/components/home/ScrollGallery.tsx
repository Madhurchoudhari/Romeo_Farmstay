'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';

export interface ScrollGalleryItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  image: string;
  href: string;
}

interface ScrollGalleryProps {
  items: readonly ScrollGalleryItem[];
  header?: ReactNode;
}

export function ScrollGallery({ items, header }: ScrollGalleryProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [shift, setShift] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(motionQuery.matches);
    const onMotionChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    motionQuery.addEventListener('change', onMotionChange);

    let raf = 0;
    const update = () => {
      raf = 0;
      const wrap = wrapRef.current;
      const track = trackRef.current;
      if (!wrap || !track) return;
      const rect = wrap.getBoundingClientRect();
      const stickyHeight = window.innerHeight - 64;
      const total = wrap.offsetHeight - stickyHeight;
      if (total <= 0) {
        setShift(0);
        return;
      }
      const progress = Math.min(1, Math.max(0, -rect.top / total));
      const viewportWidth = track.parentElement?.clientWidth ?? window.innerWidth;
      const maxShift = Math.max(0, track.scrollWidth - viewportWidth);
      setShift(progress * maxShift);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  if (reducedMotion) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {header}
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((col) => (
            <GalleryCard key={col.id} col={col} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Laptop/desktop: original static grid */}
      <div className="mx-auto mt-2 hidden max-w-6xl px-4 sm:px-6 lg:block">
        {header}
        <div className="mt-8 grid grid-cols-4 gap-5">
          {items.map((col) => (
            <GalleryCard key={col.id} col={col} />
          ))}
        </div>
      </div>

      {/* Mobile/tablet: whole section pins below navbar while images slide horizontally */}
      <div ref={wrapRef} className="relative lg:hidden" style={{ height: `${items.length * 40 + 40}vh` }}>
        <div className="sticky top-16 flex h-[calc(100vh-4rem)] flex-col overflow-hidden">
          {header && (
            <div className="mx-auto w-full max-w-6xl shrink-0 px-4 pt-4 sm:px-6">{header}</div>
          )}
          <div className="flex flex-1 items-center overflow-hidden">
            <div
              ref={trackRef}
              className="flex w-max items-center gap-5 px-4"
              style={{ transform: `translate3d(${-shift}px, 0, 0)` }}
            >
              {items.map((col) => (
                <GalleryCard key={col.id} col={col} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function GalleryCard({ col }: { col: ScrollGalleryItem }) {
  return (
    <Link
      href={col.href}
      className="group relative flex h-[38vh] w-[72vw] shrink-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#234735] p-5 text-[#F7F6F0] shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl sm:h-[44vh] sm:w-[40vw] lg:h-80 lg:w-auto"
    >
      <Image
        src={col.image}
        alt={col.title}
        fill
        sizes="(max-width: 640px) 72vw, (max-width: 1024px) 40vw, 28vw"
        className="object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B3829]/95 via-[#234735]/35 to-transparent"
      />
      <span className="relative z-10 mb-2 w-fit rounded-full bg-sage-light/95 px-3 py-0.5 text-[11px] font-semibold text-primary">
        {col.badge}
      </span>
      <h3 className="relative z-10 font-serif text-xl font-bold text-white">{col.title}</h3>
      <p className="relative z-10 mt-1 text-xs leading-relaxed text-[#EDF2E9]/90">
        {col.subtitle}
      </p>
    </Link>
  );
}
