'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Expand, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { GalleryPhoto } from '@/lib/mediaFallback';

interface PhotoGalleryProps {
  images: GalleryPhoto[];
  title: string;
}

const MAX_THUMBS = 5;

export function PhotoGallery({ images, title }: PhotoGalleryProps) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const total = images.length;
  const safeActive = Math.min(active, total - 1);
  const current = images[safeActive];
  const remaining = Math.max(0, total - MAX_THUMBS);
  const thumbs = images.slice(0, MAX_THUMBS);

  const openLightbox = useCallback((index: number) => {
    setZoomed(false);
    setLightbox(index);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightbox(null);
    setZoomed(false);
  }, []);

  const step = useCallback(
    (dir: 1 | -1) => {
      setLightbox((cur) => (cur === null ? cur : (cur + dir + total) % total));
      setZoomed(false);
    },
    [total]
  );

  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [lightbox, closeLightbox, step]);

  if (!current) return null;

  return (
    <div>
      {/* Main viewer */}
      <button
        type="button"
        onClick={() => openLightbox(safeActive)}
        aria-label={`View ${title} photos`}
        className="group relative block aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#0f1f17] text-left"
      >
        <Image
          src={current.url}
          alt={`${title} — ${current.caption}`}
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 66vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        />
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#0f1f17]/80 px-3 py-1.5 text-xs font-medium text-[#f5f1e8] backdrop-blur-xs">
          <Expand className="h-3.5 w-3.5" />
          {total} photo{total === 1 ? '' : 's'}
        </span>
      </button>

      {/* Thumbnail strip */}
      {total > 1 && (
        <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {thumbs.map((m, i) => {
            const isLastExtra = i === MAX_THUMBS - 1 && remaining > 0;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => (isLastExtra ? openLightbox(i) : setActive(i))}
                aria-label={`Photo ${i + 1} of ${title}`}
                className={`relative h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-[#0f1f17] transition-all duration-250 ${
                  i === safeActive ? 'ring-2 ring-primary ring-offset-2' : 'opacity-80 hover:opacity-100'
                }`}
              >
                <Image
                  src={m.url}
                  alt={`${title} — ${m.caption}`}
                  fill
                  sizes="112px"
                  className="object-cover"
                />
                {isLastExtra && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-sm font-bold text-white backdrop-blur-[2px]">
                    +{remaining}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Lightbox */}
      {lightbox !== null && images[lightbox] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={closeLightbox}
          role="dialog"
          aria-modal="true"
          aria-label={`${title} photo viewer`}
        >
          <button
            type="button"
            onClick={closeLightbox}
            aria-label="Close photo viewer"
            className="absolute right-4 top-4 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>

          <span className="absolute left-4 top-4 z-10 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xs">
            {lightbox + 1} / {total}
          </span>

          <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomed((z) => !z);
              }}
              aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
            </button>
          </div>

          {total > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  step(-1);
                }}
                aria-label="Previous photo"
                className="absolute left-3 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-xs transition hover:bg-white/25 sm:left-6"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  step(1);
                }}
                aria-label="Next photo"
                className="absolute right-3 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-xs transition hover:bg-white/25 sm:right-6"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}

          <div
            className="relative max-h-[85vh] w-full max-w-5xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={images[lightbox].url}
              alt={`${title} — ${images[lightbox].caption}`}
              width={1600}
              height={1000}
              className={`mx-auto max-h-[85vh] w-auto rounded-lg object-contain transition-transform duration-300 ${
                zoomed ? 'scale-[1.8] cursor-zoom-out' : 'cursor-zoom-in'
              }`}
              onClick={() => setZoomed((z) => !z)}
              priority={lightbox === 0}
            />
          </div>
        </div>
      )}
    </div>
  );
}
