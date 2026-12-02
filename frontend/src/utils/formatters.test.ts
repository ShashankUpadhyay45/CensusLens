import { describe, expect, it } from 'vitest';
import {
  formatIndianCompact,
  formatIndianDate,
  formatIndianNumber,
  formatINR,
  formatPercentage,
} from './formatters';

describe('Indian localization formatters', () => {
  it('formats population counts using Indian comma grouping', () => {
    expect(formatIndianNumber(1210854977)).toBe('1,21,08,54,977');
    expect(formatIndianNumber(100000)).toBe('1,00,000');
  });

  it('formats Lakh and Crore compact notation accurately', () => {
    expect(formatIndianCompact(1210854977)).toBe('121.09 Cr');
    expect(formatIndianCompact(150000)).toBe('1.50 Lakh');
  });

  it('formats currency strictly in INR with ₹ and never $', () => {
    const formatted = formatINR(1250000);
    expect(formatted).toContain('₹');
    expect(formatted).not.toContain('$');
    expect(formatted).toContain('12,50,000');
  });

  it('formats literacy percentages to two decimal places', () => {
    expect(formatPercentage(74.04)).toBe('74.04%');
    expect(formatPercentage(94)).toBe('94.00%');
  });

  it('formats dates in Asia/Kolkata Indian convention', () => {
    const formatted = formatIndianDate('2026-12-02T10:00:00Z');
    expect(formatted).toContain('Dec');
    expect(formatted).toContain('2026');
  });
});
