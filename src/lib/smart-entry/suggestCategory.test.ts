import { describe, it, expect } from 'vitest';
import { suggestCategory, DEFAULT_MERCHANT_KEYWORDS } from './suggestCategory';
import { suggestPaymentMode } from './suggestPaymentMode';
import { DEFAULT_CATEGORIES, DEFAULT_PAYMENT_MODES } from '@/lib/storage';
import type { Expense } from '@/types';

describe('suggestCategory', () => {
  it('maps swiggy to Dining Out via keywords', () => {
    const result = suggestCategory('SWIGGY INDIA', DEFAULT_CATEGORIES);
    expect(result.source).toBe('keyword');
    expect(result.categoryId).toBe('cat_6'); // Dining Out
  });

  it('maps uber to Transport', () => {
    const result = suggestCategory('UBER INDIA', DEFAULT_CATEGORIES);
    expect(result.source).toBe('keyword');
    expect(result.categoryId).toBe('cat_3');
  });

  it('maps amazon to Shopping', () => {
    const result = suggestCategory('AMAZON PAY', DEFAULT_CATEGORIES);
    expect(result.source).toBe('keyword');
    expect(result.categoryId).toBe('cat_8');
  });

  it('falls back to most-used category from history', () => {
    const expenses: Expense[] = [
      {
        id: '1',
        date: '2026-11-01',
        description: 'Corner Bookstore',
        amount: 200,
        categoryId: 'cat_8',
        paymentModeId: 'pm_1',
        createdAt: '2026-11-01T10:00:00.000Z',
        merchant: 'Corner Bookstore',
      },
      {
        id: '2',
        date: '2026-11-02',
        description: 'Corner Bookstore',
        amount: 180,
        categoryId: 'cat_8',
        paymentModeId: 'pm_1',
        createdAt: '2026-11-02T10:00:00.000Z',
        merchant: 'Corner Bookstore',
      },
      {
        id: '3',
        date: '2026-11-03',
        description: 'Corner Bookstore',
        amount: 220,
        categoryId: 'cat_2',
        paymentModeId: 'pm_1',
        createdAt: '2026-11-03T10:00:00.000Z',
        merchant: 'Corner Bookstore',
      },
    ];
    const result = suggestCategory('Corner Bookstore', DEFAULT_CATEGORIES, expenses);
    expect(result.source).toBe('history');
    expect(result.categoryId).toBe('cat_8');
  });

  it('returns none when no match', () => {
    const result = suggestCategory('ZZZ UNKNOWN VENDOR', DEFAULT_CATEGORIES, []);
    expect(result).toEqual({ categoryId: null, source: 'none' });
  });

  it('accepts an editable keyword map override', () => {
    const custom = { ...DEFAULT_MERCHANT_KEYWORDS, acme: ['Investments'] };
    const result = suggestCategory('ACME CORP', DEFAULT_CATEGORIES, [], custom);
    expect(result.source).toBe('keyword');
    expect(result.categoryId).toBe('cat_11');
  });
});

describe('suggestPaymentMode', () => {
  it.each([
    ['UPI', 'pm_1'],
    ['credit card', 'pm_3'],
    ['debit card', 'pm_4'],
    ['net banking', 'pm_5'],
  ] as const)('maps %s hint', (hint, expectedId) => {
    expect(suggestPaymentMode(hint, DEFAULT_PAYMENT_MODES)).toBe(expectedId);
  });

  it('returns null for missing hint', () => {
    expect(suggestPaymentMode(null, DEFAULT_PAYMENT_MODES)).toBeNull();
  });
});
