import { describe, expect, it } from 'vitest';
import { formatDateInTimezone, formatDateRange, formatInrFromPaise } from '../src/lib/format.js';

describe('format helpers', () => {
  it('formats paise as INR currency cleanly', () => {
    expect(formatInrFromPaise(1200000)).toBe('₹12,000');
    expect(formatInrFromPaise(125050)).toBe('₹1,250.50');
    expect(formatInrFromPaise(0)).toBe('₹0');
  });

  it('formats UTC timestamps into farmhouse local timezone (Asia/Kolkata)', () => {
    // 2026-12-01T19:00:00Z is 2026-12-02 00:30 AM in Asia/Kolkata
    const formatted = formatDateInTimezone('2026-12-01T19:00:00.000Z', 'Asia/Kolkata', false);
    expect(formatted).toContain('02');
    expect(formatted).toContain('Dec');
    expect(formatted).toContain('2026');
  });

  it('formats date ranges consistently', () => {
    expect(formatDateRange('2026-12-10', '2026-12-12', 'Asia/Kolkata')).toBe(
      '10 Dec 2026 – 12 Dec 2026'
    );
  });
});
