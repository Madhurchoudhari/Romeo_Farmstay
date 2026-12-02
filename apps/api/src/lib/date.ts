/**
 * Timezone-safe calendar date helpers (ISO YYYY-MM-DD).
 * All booking dates are evaluated in the farmhouse's local timezone (default Asia/Kolkata).
 */

export function getLocalTodayIso(timezone: string, now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export function formatUtcDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  const dt = toUtcDate(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcDateIso(dt);
}

export function diffDaysIso(checkIn: string, checkOut: string): number {
  const start = toUtcDate(checkIn).getTime();
  const end = toUtcDate(checkOut).getTime();
  return Math.round((end - start) / (24 * 60 * 60 * 1000));
}

export function getDayOfWeekIso(isoDate: string): number {
  return toUtcDate(isoDate).getUTCDay();
}

export function iterateNights(checkIn: string, checkOut: string): string[] {
  const nights = diffDaysIso(checkIn, checkOut);
  const result: string[] = [];
  for (let i = 0; i < nights; i += 1) {
    result.push(addDaysIso(checkIn, i));
  }
  return result;
}
