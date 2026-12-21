'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDaysIso, getTodayIsoInTimezone } from '@/lib/format';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface DateRangePickerProps {
  checkIn: string; // ISO yyyy-mm-dd or ''
  checkOut: string;
  minDate?: string; // ISO, defaults to today
  maxDate?: string; // ISO
  onChange: (checkIn: string, checkOut: string) => void;
}

/** Calendar-icon button that opens a range picker popover. */
export function DateRangePicker({
  checkIn,
  checkOut,
  minDate,
  maxDate,
  onChange,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const todayIso = getTodayIsoInTimezone('Asia/Kolkata');
  const minIso = minDate ?? todayIso;
  const maxIso = maxDate ?? addDaysIso(todayIso, 365);

  const [cursor, setCursor] = useState(() => {
    const base = checkIn || minIso;
    const [y, m] = base.split('-').map(Number);
    return { year: y, month: m - 1 };
  });

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const cells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const leading = first.getDay();
    const arr: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < leading; i += 1) arr.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      arr.push({
        iso: toIsoDate(new Date(cursor.year, cursor.month, d)),
        day: d,
      });
    }
    return arr;
  }, [cursor]);

  const canGoPrev =
    cursor.year * 100 + cursor.month + 1 > Number(minIso.slice(0, 7).replace('-', ''));
  const canGoNext =
    toIsoDate(new Date(cursor.year, cursor.month + 1, 1)) <= maxIso;

  const handlePick = (iso: string) => {
    if (iso < minIso || iso > maxIso) return;
    if (!checkIn || (checkIn && checkOut)) {
      onChange(iso, '');
      return;
    }
    if (iso <= checkIn) {
      onChange(iso, '');
      return;
    }
    onChange(checkIn, iso);
    setOpen(false);
  };

  const inRange = (iso: string) =>
    Boolean(checkIn && checkOut && iso > checkIn && iso < checkOut);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label="Open calendar to pick dates"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex h-[42px] w-[42px] items-center justify-center rounded-lg border transition ${
          open
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-border bg-cream/60 text-primary hover:border-primary'
        }`}
      >
        <CalendarDays className="h-4.5 w-4.5" />
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[264px] rounded-xl border border-border bg-surface p-3 shadow-xl">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                setCursor((c) =>
                  c.month === 0
                    ? { year: c.year - 1, month: 11 }
                    : { ...c, month: c.month - 1 }
                )
              }
              disabled={!canGoPrev}
              aria-label="Previous month"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border text-ink transition hover:bg-cream disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <p className="text-sm font-semibold text-ink">
              {MONTH_NAMES[cursor.month]} {cursor.year}
            </p>
            <button
              type="button"
              onClick={() =>
                setCursor((c) =>
                  c.month === 11
                    ? { year: c.year + 1, month: 0 }
                    : { ...c, month: c.month + 1 }
                )
              }
              disabled={!canGoNext}
              aria-label="Next month"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border text-ink transition hover:bg-cream disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7">
            {WEEKDAYS.map((w, i) => (
              <div key={`${w}-${i}`} className="pb-1 text-center text-[10px] font-semibold text-ink-muted">
                {w}
              </div>
            ))}
            {cells.map((cell, i) => {
              if (cell === null) return <div key={`blank-${i}`} />;
              const disabled = cell.iso < minIso || cell.iso > maxIso;
              const isStart = cell.iso === checkIn;
              const isEnd = cell.iso === checkOut;
              const range = inRange(cell.iso);
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => handlePick(cell.iso)}
                  className={`relative flex h-8 items-center justify-center text-[11px] transition-colors ${
                    isStart || isEnd
                      ? 'rounded-full bg-primary font-bold text-white'
                      : range
                        ? 'bg-primary/15 font-medium text-primary'
                        : disabled
                          ? 'text-ink-muted/30'
                          : 'rounded-full text-ink hover:bg-sage-light'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <p className="mt-2 border-t border-border pt-2 text-center text-[10px] text-ink-muted">
            {checkIn && !checkOut
              ? 'Now pick check-out date'
              : 'Pick check-in, then check-out'}
          </p>
        </div>
      )}
    </div>
  );
}
