import { describe, it, expect, vi, afterEach } from 'vitest';
import { toLocalDateString, addLocalDays, localDateDaysAgo, parseLocalDate } from './date';

describe('toLocalDateString', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('formats a midday local date as YYYY-MM-DD', () => {
    const d = new Date(2024, 5, 15, 12, 0, 0);
    expect(toLocalDateString(d)).toBe('2024-06-15');
  });

  it('keeps the local calendar day at midnight (IST 00:00–05:30 case)', () => {
    const utcInstant = new Date('2024-01-14T18:30:00.000Z');
    expect(utcInstant.toISOString().slice(0, 10)).toBe('2024-01-14');

    vi.spyOn(utcInstant, 'getFullYear').mockReturnValue(2024);
    vi.spyOn(utcInstant, 'getMonth').mockReturnValue(0);
    vi.spyOn(utcInstant, 'getDate').mockReturnValue(15);

    expect(toLocalDateString(utcInstant)).toBe('2024-01-15');
  });

  it('defaults to today when no argument is passed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 2, 5, 1, 0, 0));
    expect(toLocalDateString()).toBe('2025-03-05');
  });
});

describe('parseLocalDate', () => {
  it('parses YYYY-MM-DD as a local calendar date', () => {
    const d = parseLocalDate('2024-01-15');
    expect(d.getFullYear()).toBe(2024);
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(15);
  });

  it('does not shift the day the way Date.parse / new Date(ymd) can', () => {
    const parsed = parseLocalDate('2024-06-01');
    expect(toLocalDateString(parsed)).toBe('2024-06-01');
    expect(parsed.getHours()).toBe(0);
  });
});

describe('addLocalDays / localDateDaysAgo', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('adds days without UTC shift', () => {
    const base = new Date(2024, 0, 31, 1, 0, 0);
    expect(toLocalDateString(addLocalDays(base, 1))).toBe('2024-02-01');
  });

  it('returns yesterday in local time', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 5, 10, 0, 30, 0));
    expect(localDateDaysAgo(1)).toBe('2024-06-09');
  });
});
