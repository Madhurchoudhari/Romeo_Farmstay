'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';

interface Place {
  image: string;
  name: string;
  tagline: string;
  description: string;
}

const PLACES: Place[] = [
  {
    image: '/assets/images/places/bibi-ka-maqbara.jpg',
    name: 'Bibi Ka Maqbara',
    tagline: 'The Mini Taj of the Deccan',
    description:
      'Aurangzeb’s marble mausoleum in memory of his wife — often called the Dakkhani Taj. A serene Mughal masterpiece just minutes from the city.',
  },
  {
    image: '/assets/images/places/daulatabad-fort.jpg',
    name: 'Daulatabad Fort',
    tagline: 'The Invincible Fortress',
    description:
      'A 12th-century hill fort with a legendary dark passage, Chand Minar tower and sweeping views — one of Maharashtra’s most dramatic historical sites.',
  },
  {
    image: '/assets/images/places/grishneshwar.jpg',
    name: 'Grishneshwar Jyotirlinga',
    tagline: 'One of the 12 Jyotirlingas',
    description:
      'A revered Shiva pilgrimage at Verul near Daulatabad — rebuilt by Ahilyabai Holkar with intricate carvings and a historic spiritual aura.',
  },
  {
    image: '/assets/images/places/shani-shingnapur.jpg',
    name: 'Shani Shingnapur',
    tagline: 'The Temple Without a Shani Idol',
    description:
      'A famous pilgrimage village where Lord Shani is worshipped through a black stone and Navagraha pillars — a unique Marathwada spiritual landmark.',
  },
  {
    image: '/assets/images/places/ellora-kailasa.jpg',
    name: 'Ellora Caves',
    tagline: 'Kailasa Temple, Carved From One Rock',
    description:
      'A UNESCO World Heritage site where 34 monasteries and temples were sculpted out of a single basalt cliff — Hindu, Buddhist and Jain marvels together.',
  },
  {
    image: '/assets/images/places/ellora-cave16.jpg',
    name: 'Ellora — Cave 16',
    tagline: 'The Grand Kailasanatha Hall',
    description:
      'Walk through intricately carved halls, pillars and deities frozen in stone for over a thousand years. Best visited at golden hour.',
  },
  {
    image: '/assets/images/places/ajanta-caves.jpg',
    name: 'Ajanta Caves',
    tagline: '2,000-Year-Old Buddhist Art',
    description:
      'Thirty rock-cut caves hiding some of the finest surviving ancient Indian paintings and sculpture — a UNESCO treasure in the nearby hills.',
  },
  {
    image: '/assets/images/places/mhaismal.jpg',
    name: 'Mhaismal',
    tagline: 'Marathwada’s Hill Station',
    description:
      'A scenic hill station in the nearby ranges — misty mornings, viewpoint trails and Girija Mata temple. A perfect nature escape from the plains.',
  },
];

const AUTOPLAY_MS = 6500;

export function PlacesSlider() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const go = useCallback((dir: 1 | -1) => {
    setIndex((i) => (i + dir + PLACES.length) % PLACES.length);
  }, []);

  useEffect(() => {
    if (paused) return;
    timerRef.current = setInterval(() => go(1), AUTOPLAY_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [paused, go]);

  const place = PLACES[index];

  return (
    <section
      id="gallery"
      aria-label="Places near Chhatrapati Sambhajinagar"
      className="relative h-[78vh] min-h-[520px] w-full scroll-mt-20 overflow-hidden bg-[#13261C] text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Slides */}
      {PLACES.map((p, i) => (
        <div
          key={p.name + i}
          aria-hidden={i !== index}
          className={`absolute inset-0 transition-opacity duration-1000 ${
            i === index ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <Image
            src={p.image}
            alt={p.name}
            fill
            sizes="100vw"
            priority={i === 0}
            className={`object-cover transition-transform duration-[8000ms] ease-out ${
              i === index ? 'scale-105' : 'scale-100'
            }`}
          />
        </div>
      ))}

      {/* Overlays */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#13261C]/95 via-[#13261C]/35 to-[#13261C]/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#13261C]/70 via-transparent to-transparent"
      />

      {/* Top text block */}
      <div className="relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-end px-4 pb-24 sm:px-6 md:justify-center md:pb-0">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#EDF2E9] backdrop-blur-sm">
            <MapPin className="h-3.5 w-3.5 text-sage" />
            Near Chhatrapati Sambhajinagar
          </p>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.22em] text-sage">
            {place.tagline}
          </p>
          <h2 className="mt-2 font-serif text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            {place.name}
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#F7F6F0]/90 sm:text-base">
            {place.description}
          </p>
          <div className="mt-5 flex items-center gap-3">
            <span className="rounded-full bg-[#4E8F46] px-4 py-1.5 text-xs font-semibold text-white">
              Perfect day-trip
            </span>
            <span className="text-xs text-[#EDF2E9]/80">
              From your farmhouse stay
            </span>
          </div>
        </div>
      </div>

      {/* Arrows */}
      <button
        type="button"
        aria-label="Previous place"
        onClick={() => go(-1)}
        className="absolute left-4 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-[#234735]/60 text-white backdrop-blur-sm transition hover:bg-[#234735] md:flex"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        aria-label="Next place"
        onClick={() => go(1)}
        className="absolute right-4 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-[#234735]/60 text-white backdrop-blur-sm transition hover:bg-[#234735] md:flex"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      {/* Dots */}
      <div className="absolute bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
        {PLACES.map((p, i) => (
          <button
            key={p.name + i}
            type="button"
            aria-label={`Go to ${p.name}`}
            onClick={() => setIndex(i)}
            className={`h-2 rounded-full transition-all duration-300 ${
              i === index ? 'w-8 bg-sage' : 'w-2 bg-white/50 hover:bg-white/80'
            }`}
          />
        ))}
      </div>

      {/* Slide counter */}
      <div className="absolute bottom-6 right-6 z-20 hidden text-xs font-medium tracking-widest text-[#EDF2E9]/80 sm:block">
        {String(index + 1).padStart(2, '0')} / {String(PLACES.length).padStart(2, '0')}
      </div>
    </section>
  );
}
