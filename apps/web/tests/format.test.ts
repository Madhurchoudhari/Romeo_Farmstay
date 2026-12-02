import { describe, expect, it } from 'vitest';
import { diffNights, formatDateRange, formatInrFromPaise } from '@/lib/format';

describe('web format helpers', () => {
  it('formats paise as INR', () => {
    expect(formatInrFromPaise(1600000)).toBe('₹16,000');
    expect(formatInrFromPaise(9950)).toBe('₹99.50');
  });

  it('computes nights and formats local date ranges', () => {
    expect(diffNights('2026-12-10', '2026-12-11')).toBe(1);
    expect(formatDateRange('2026-12-10', '2026-12-12', 'Asia/Kolkata')).toBe(
      '10 Dec 2026 – 12 Dec 2026'
    );
  });
});
