'use client';

import { useEffect, useRef, useState } from 'react';
import { Quote } from 'lucide-react';
import { GUEST_STORIES } from '@/lib/mediaFallback';
import type { WebsiteStoryItem } from '@romeo/shared';

const SPEED_PX_PER_SEC = 60;

function StoryCard({ quote, author, stay }: WebsiteStoryItem) {
  return (
    <blockquote className="flex w-[300px] shrink-0 flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md sm:w-[340px]">
      <div>
        <Quote className="h-5 w-5 text-sage" />
        <p className="mt-3 text-sm leading-relaxed text-ink">&ldquo;{quote}&rdquo;</p>
      </div>
      <footer className="mt-5 border-t border-border pt-3 text-xs">
        <p className="font-semibold text-ink">{author}</p>
        <p className="text-ink-muted">{stay}</p>
      </footer>
    </blockquote>
  );
}

export function GuestStoriesMarquee({
  stories = GUEST_STORIES as unknown as WebsiteStoryItem[],
}: {
  stories?: WebsiteStoryItem[];
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused || hovered;

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let raf = 0;
    let last = performance.now();
    let offset = 0;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!pausedRef.current && !document.hidden) {
        offset += SPEED_PX_PER_SEC * dt;
        // Loop seamlessly: content is duplicated once, so half the scroll
        // width is one full set of stories.
        const half = track.scrollWidth / 2;
        if (half > 0 && offset >= half) offset -= half;
        track.style.transform = `translateX(${-offset}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const isPaused = paused || hovered;

  return (
    <div
      className="group/stories relative mt-8 cursor-pointer overflow-hidden"
      onClick={() => setPaused((p) => !p)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      role="button"
      aria-pressed={isPaused}
      aria-label={isPaused ? 'Resume scrolling guest stories' : 'Pause scrolling guest stories'}
      title={isPaused ? 'Click to resume' : 'Click to pause'}
    >
      <div ref={trackRef} className="flex w-max gap-5 pr-5 will-change-transform">
        {[...stories, ...stories].map((story, i) => (
          <StoryCard key={`${story.author}-${i}`} {...story} />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-sage-light to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-sage-light to-transparent" />
    </div>
  );
}
