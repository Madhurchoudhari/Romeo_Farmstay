import { formatDateRange, formatInrFromPaise } from '../src/lib/format';

describe('mobile format helpers', () => {
  it('formats paise as INR', () => {
    expect(formatInrFromPaise(1500000)).toBe('₹15,000');
    expect(formatInrFromPaise(125050)).toBe('₹1,250.50');
  });

  it('formats date ranges in farmhouse local timezone', () => {
    expect(formatDateRange('2026-12-10', '2026-12-12', 'Asia/Kolkata')).toBe(
      '10 Dec 2026 – 12 Dec 2026'
    );
  });
});
