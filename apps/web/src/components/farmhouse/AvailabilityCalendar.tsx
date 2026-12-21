'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { FarmhouseCalendarDay, FarmhouseCalendarDayStatus } from '@romeo/shared';
import { webApi } from '@/lib/apiClient';
import { formatInrFromPaise, getTodayIsoInTimezone } from '@/lib/format';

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

function cellClass(status: FarmhouseCalendarDayStatus | undefined, isToday: boolean): string {
  const base =
    'flex h-8 w-8 items-center justify-center rounded-full text-[11px] transition-colors sm:h-9 sm:w-9 sm:text-xs';
  if (!status) return `${base} text-ink-muted/30`;
  switch (status) {
    case 'past':
      return `${base} text-ink-muted/30 line-through`;
    case 'booked':
      return `${base} bg-rose-100 font-medium text-rose-800`;
    case 'blocked':
      return `${base} bg-amber-100 font-medium text-amber-800`;
    case 'available':
      return `${base} text-ink hover:bg-sage-light ${isToday ? 'ring-2 ring-primary' : ''}`;
  }
}

function slotDotClass(status: FarmhouseCalendarDayStatus): string {
  switch (status) {
    case 'booked':
      return 'bg-rose-500';
    case 'blocked':
      return 'bg-amber-500';
    case 'available':
      return 'bg-emerald-500';
    default:
      return 'bg-ink-muted/30';
  }
}

const SLOT_STATUS_LABEL: Record<FarmhouseCalendarDayStatus, string> = {
  past: 'Past',
  available: 'Available',
  booked: 'Booked',
  blocked: 'Blocked',
};

interface AvailabilityCalendarProps {
  farmhouseId: string;
  bookingHorizonDays: number;
  timezone: string;
  slug?: string;
}

export function AvailabilityCalendar({
  farmhouseId,
  bookingHorizonDays,
  timezone,
  slug,
}: AvailabilityCalendarProps) {
  const [open, setOpen] = useState(false);
  const [daysByDate, setDaysByDate] = useState<Map<string, FarmhouseCalendarDay> | null>(null);
  const [rangeEnd, setRangeEnd] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const todayIso = useMemo(() => getTodayIsoInTimezone(timezone), [timezone]);
  const [cursor, setCursor] = useState(() => {
    const [y, m] = todayIso.split('-').map(Number);
    return { year: y, month: m - 1 };
  });

  useEffect(() => {
    let cancelled = false;
    const to = (() => {
      const d = new Date(`${todayIso}T00:00:00`);
      d.setDate(d.getDate() + Math.min(bookingHorizonDays, 186));
      return toIsoDate(d);
    })();
    webApi
      .getFarmhouseCalendar(farmhouseId, todayIso, to)
      .then((res) => {
        if (cancelled) return;
        setDaysByDate(new Map(res.data.days.map((d) => [d.date, d])));
        setRangeEnd(res.data.to);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [farmhouseId, todayIso, bookingHorizonDays]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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

  const currentMonthStart = Number(todayIso.slice(0, 7).replace('-', ''));
  const cursorMonthStart = cursor.year * 100 + cursor.month + 1;
  const canGoPrev = cursorMonthStart > currentMonthStart;
  const nextMonthStartIso = toIsoDate(new Date(cursor.year, cursor.month + 1, 1));
  const canGoNext = !rangeEnd || nextMonthStartIso <= rangeEnd;

  const selectedDay = selectedDate ? daysByDate?.get(selectedDate) : undefined;
  const hasAnySlots = useMemo(
    () => Boolean(daysByDate && [...daysByDate.values()].some((d) => (d.slots?.length ?? 0) > 0)),
    [daysByDate]
  );

  if (failed) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-hover"
      >
        <CalendarDays className="h-4 w-4" />
        Check Calendar — see available dates
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Availability calendar"
            className="max-h-[90vh] w-full max-w-xs overflow-y-auto rounded-2xl border border-border bg-surface p-4 shadow-2xl sm:max-w-sm sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-semibold text-ink">
                  Availability Calendar
                </h2>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                  You can check the bookings and book according to the available dates.
                  {hasAnySlots ? ' Tap a date to see day-use slots.' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close calendar"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-cream hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between">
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink transition hover:bg-cream disabled:opacity-30"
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink transition hover:bg-cream disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-2 grid grid-cols-7 gap-0.5">
              {WEEKDAYS.map((w, i) => (
                <div
                  key={`${w}-${i}`}
                  className="pb-1 text-center text-[10px] font-semibold text-ink-muted"
                >
                  {w}
                </div>
              ))}
              {cells.map((cell, i) =>
                cell === null ? (
                  <div key={`blank-${i}`} />
                ) : (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() =>
                      setSelectedDate((prev) => (prev === cell.iso ? null : cell.iso))
                    }
                    className={`${cellClass(daysByDate?.get(cell.iso)?.status, cell.iso === todayIso)} relative flex-col !h-auto min-h-9 py-0.5`}
                    title={cell.iso}
                  >
                    <span>{cell.day}</span>
                    {(daysByDate?.get(cell.iso)?.slots?.length ?? 0) > 0 && (
                      <span className="mt-0.5 flex gap-0.5">
                        {daysByDate!
                          .get(cell.iso)!
                          .slots!.slice(0, 4)
                          .map((s) => (
                            <span
                              key={s.slotId}
                              className={`h-1 w-1 rounded-full ${slotDotClass(s.status)}`}
                            />
                          ))}
                      </span>
                    )}
                  </button>
                )
              )}
            </div>

            {/* Selected date — day-use slot statuses */}
            {selectedDay?.slots && selectedDay.slots.length > 0 && (
              <div className="mt-3 rounded-lg border border-border bg-cream/60 p-3">
                <p className="text-xs font-semibold text-ink">
                  Day-use slots on {selectedDate}
                </p>
                <ul className="mt-2 space-y-1.5">
                  {selectedDay.slots.map((s) => (
                    <li
                      key={s.slotId}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{s.name}</p>
                        <p className="text-[11px] text-ink-muted">
                          {s.startTime} – {s.endTime} · {formatInrFromPaise(s.pricePaise)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            s.status === 'available'
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.status === 'booked'
                                ? 'bg-rose-100 text-rose-800'
                                : s.status === 'blocked'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-stone-100 text-ink-muted'
                          }`}
                        >
                          {SLOT_STATUS_LABEL[s.status]}
                        </span>
                        {s.status === 'available' && slug && (
                          <Link
                            href={`/farmhouses/${slug}?check_in=${selectedDate}&stay=DAY_USE&slot=${s.slotId}`}
                            className="rounded-md bg-primary px-2 py-1 text-[10px] font-semibold text-white hover:bg-primary-hover"
                          >
                            Book
                          </Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-border pt-3 text-[10px] text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Available
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-400" /> Booked
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Blocked
              </span>
              {hasAnySlots && (
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Day-use slot
                </span>
              )}
            </div>

            {!daysByDate && (
              <p className="mt-3 text-center text-[11px] text-ink-muted">
                Loading availability…
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
