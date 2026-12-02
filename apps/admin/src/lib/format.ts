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

export function formatDateInTimezone(
  value: string | Date,
  timezone = 'Asia/Kolkata',
  withTime = false
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';

  const options: Intl.DateTimeFormatOptions = {
    timeZone: timezone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: true } : {}),
  };

  return new Intl.DateTimeFormat('en-IN', options).format(date);
}

export function formatIsoDateLocal(isoDate: string, timezone = 'Asia/Kolkata'): string {
  // Date-only YYYY-MM-DD strings represent local calendar nights; anchor at noon UTC to prevent day shift
  const normalized = isoDate.length === 10 ? `${isoDate}T12:00:00.000Z` : isoDate;
  return formatDateInTimezone(normalized, timezone, false);
}

export function formatDateRange(
  checkIn: string,
  checkOut: string,
  timezone = 'Asia/Kolkata'
): string {
  return `${formatIsoDateLocal(checkIn.slice(0, 10), timezone)} – ${formatIsoDateLocal(checkOut.slice(0, 10), timezone)}`;
}
