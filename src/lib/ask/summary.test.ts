import { describe, expect, it } from 'vitest';
import type { Category, Expense } from '@/types';
import { buildExpenseSummary, collectSummaryNumbers } from './summary';

const categories: Category[] = [
  { id: 'food', name: 'Food', budgetType: 'Need' },
  { id: 'travel', name: 'Travel', budgetType: 'Want' },
];

function expense(
  partial: Partial<Expense> & Pick<Expense, 'date' | 'amount' | 'categoryId'>
): Expense {
  return {
    id: partial.id ?? Math.random().toString(36).slice(2),
    description: partial.description ?? 'Item',
    paymentModeId: 'cash',
    createdAt: '2026-01-01T00:00:00.000Z',
    merchant: partial.merchant,
    ...partial,
  };
}

describe('buildExpenseSummary', () => {
  it('builds per-month, category, merchant, and month-over-month facts', () => {
    const now = new Date(2026, 5, 15); // June 2026
    const expenses = [
      expense({
        date: '2026-06-02',
        amount: 500,
        categoryId: 'food',
        merchant: 'Cafe',
        description: 'Lunch',
      }),
      expense({
        date: '2026-06-10',
        amount: 200,
        categoryId: 'food',
        merchant: 'Cafe',
      }),
      expense({
        date: '2026-05-20',
        amount: 1000,
        categoryId: 'travel',
        merchant: 'Uber',
      }),
      expense({
        date: '2025-01-01',
        amount: 9999,
        categoryId: 'food',
        merchant: 'Old',
      }),
    ];

    const summary = buildExpenseSummary(expenses, categories, {
      months: 3,
      topMerchants: 5,
      now,
    });

    expect(summary.monthsCovered).toEqual(['2026-04', '2026-05', '2026-06']);
    expect(summary.thisMonth?.total).toBe(700);
    expect(summary.lastMonth?.total).toBe(1000);
    expect(summary.monthDelta).toBe(-300);
    expect(summary.perCategoryRecent.find(c => c.categoryName === 'Food')?.total).toBe(700);
    expect(summary.topMerchants[0]).toMatchObject({ merchant: 'Uber', total: 1000 });
    expect(summary.text).toContain('"Cafe": ₹700');
    expect(summary.expenseCount).toBe(3);
  });

  it('exposes numbers for grounding checks', () => {
    const summary = buildExpenseSummary(
      [expense({ date: '2026-06-01', amount: 123.45, categoryId: 'food', merchant: 'X' })],
      categories,
      { months: 1, now: new Date(2026, 5, 1) }
    );
    const nums = collectSummaryNumbers(summary);
    expect(nums.has('123.45')).toBe(true);
  });
});
