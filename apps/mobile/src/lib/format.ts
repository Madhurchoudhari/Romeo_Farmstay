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
