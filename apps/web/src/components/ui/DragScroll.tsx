'use client';

import { useRef, type ReactNode } from 'react';

interface DragScrollProps {
  children: ReactNode;
  className?: string;
}

/** Horizontally scrollable container: touch swipe natively, mouse drag on desktop. */
export function DragScroll({ children, className = '' }: DragScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const drag = useRef({ down: false, captured: false, startX: 0, startScroll: 0, moved: false });

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = ref.current;
    if (!el) return;
    drag.current = { down: true, captured: false, startX: e.clientX, startScroll: el.scrollLeft, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || !drag.current.down) return;
    const dx = e.clientX - drag.current.startX;
    if (Math.abs(dx) > 4) {
      drag.current.moved = true;
      // Capture pointer only once a real drag starts — capturing on mousedown
      // would retarget the click event and break Link navigation inside cards.
      if (!drag.current.captured) {
        drag.current.captured = true;
        el.setPointerCapture(e.pointerId);
      }
    }
    el.scrollLeft = drag.current.startScroll - dx;
  };

  const endDrag = () => {
    drag.current.down = false;
    drag.current.captured = false;
  };

  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.moved = false;
    }
  };

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onClickCapture={onClickCapture}
      className={`flex snap-x snap-mandatory gap-6 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {children}
    </div>
  );
}
