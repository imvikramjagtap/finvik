import { describe, expect, it } from 'vitest';
import type { Expense } from '@/types';
import { collectImportedIds, findLikelyDuplicate, hasImportedId } from './dedupe';

function expense(partial: Partial<Expense> & Pick<Expense, 'id'>): Expense {
  return {
    date: '2026-12-12',
    description: 'Swiggy',
    amount: 249.5,
    categoryId: 'cat_6',
    paymentModeId: 'pm_1',
    createdAt: '2026-12-12T10:00:00.000Z',
    ...partial,
  };
}

describe('import dedupe', () => {
  it('detects previously imported ids', () => {
    const expenses = [
      expense({ id: 'e1', importId: 'upi:111' }),
      expense({ id: 'e2', merchant: 'Cafe' }),
    ];
    expect(collectImportedIds(expenses).has('upi:111')).toBe(true);
    expect(hasImportedId(expenses, 'upi:111')).toBe(true);
    expect(hasImportedId(expenses, 'upi:222')).toBe(false);
  });

  it('flags likely duplicates by date, amount, and merchant', () => {
    const expenses = [expense({ id: 'e1', merchant: 'Swiggy' })];
    const hit = findLikelyDuplicate(
      {
        id: 'upi:new',
        type: 'expense',
        date: '2026-12-12',
        amount: 249.5,
        merchant: 'swiggy',
      },
      expenses
    );
    expect(hit?.id).toBe('e1');
  });

  it('does not flag when amount or date differs', () => {
    const expenses = [expense({ id: 'e1', merchant: 'Swiggy' })];
    expect(
      findLikelyDuplicate(
        { id: 'a', type: 'expense', date: '2026-12-12', amount: 100, merchant: 'Swiggy' },
        expenses
      )
    ).toBeUndefined();
    expect(
      findLikelyDuplicate(
        { id: 'b', type: 'expense', date: '2026-12-11', amount: 249.5, merchant: 'Swiggy' },
        expenses
      )
    ).toBeUndefined();
  });

  it('falls back to description when merchant is missing on the expense', () => {
    const expenses = [expense({ id: 'e1', description: 'Zomato', merchant: undefined })];
    const hit = findLikelyDuplicate(
      { id: 'z', type: 'expense', date: '2026-12-12', amount: 249.5, merchant: 'Zomato' },
      expenses
    );
    expect(hit?.id).toBe('e1');
  });
});
