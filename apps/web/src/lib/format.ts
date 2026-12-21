export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  const hasFraction = paise % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(rupees);
}

export function formatIsoDateLocal(isoDate: string, timezone = 'Asia/Kolkata'): string {
  const normalized = isoDate.length === 10 ? `${isoDate}T12:00:00.000Z` : isoDate;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateRange(
  checkIn: string,
  checkOut: string,
  timezone = 'Asia/Kolkata'
): string {
  return `${formatIsoDateLocal(checkIn.slice(0, 10), timezone)} – ${formatIsoDateLocal(
    checkOut.slice(0, 10),
    timezone
  )}`;
}

export function diffNights(checkIn: string, checkOut: string): number {
  const a = new Date(`${checkIn}T00:00:00.000Z`).getTime();
  const b = new Date(`${checkOut}T00:00:00.000Z`).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function getTodayIsoInTimezone(timezone = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildIcsContent(params: {
  referenceCode: string;
  farmhouseName: string;
  checkIn: string;
  checkOut: string;
}): string {
  const dtStart = params.checkIn.replace(/-/g, '');
  const dtEnd = params.checkOut.replace(/-/g, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Roamio Farmstay//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${params.referenceCode}@romeofarmstay.local`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:Stay at ${params.farmhouseName} (${params.referenceCode})`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
