import { describe, it, expect } from 'vitest';
import { formatDate } from './index';

describe('formatDate', () => {
  it('formats a YYYY-MM-DD day key without UTC shift', () => {
    const label = formatDate('2024-01-15');
    expect(label).toMatch(/15/);
    expect(label).toMatch(/2024/);
  });

  it('keeps the local calendar day for early-year dates', () => {
    // new Date('2024-01-01') is UTC midnight and can show Dec 31 in US timezones
    const label = formatDate('2024-01-01');
    expect(label).toMatch(/1/);
    expect(label).toMatch(/2024/);
    expect(label.toLowerCase()).not.toMatch(/dec|31/);
  });
});
