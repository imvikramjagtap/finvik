import { describe, it, expect } from 'vitest';
import { formatMoneyValue } from './useMoney';

describe('formatMoneyValue', () => {
  it('formats INR when public', () => {
    expect(formatMoneyValue(1500, false)).toContain('1,500');
  });

  it('masks when private', () => {
    expect(formatMoneyValue(1500, true)).toBe('••••');
  });
});
