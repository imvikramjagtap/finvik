import { describe, it, expect } from 'vitest';
import { formatMoneyValue, formatAxisValue } from './useMoney';

describe('formatMoneyValue', () => {
  it('formats INR when public', () => {
    expect(formatMoneyValue(1500, false)).toContain('1,500');
  });

  it('masks when private', () => {
    expect(formatMoneyValue(1500, true)).toBe('••••');
  });
});

describe('formatAxisValue', () => {
  it('formats compact INR thousands when public', () => {
    expect(formatAxisValue(25000, false)).toBe('₹25k');
  });

  it('masks when private', () => {
    expect(formatAxisValue(25000, true)).toBe('••••');
  });
});
