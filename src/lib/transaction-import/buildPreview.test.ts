import { describe, expect, it } from 'vitest';
import type { Expense } from '@/types';
import { DEFAULT_CATEGORIES, DEFAULT_PAYMENT_MODES } from '@/lib/storage';
import { buildImportPreview } from './buildPreview';
import { previewRowsToExpenseDrafts, summarizeImport } from './applyImport';

function expense(partial: Partial<Expense> & Pick<Expense, 'id'>): Expense {
  return {
    date: '2026-12-12',
    description: 'Swiggy',
    amount: 249.5,
    categoryId: 'cat_6',
    paymentModeId: 'pm_1',
    createdAt: '2026-12-12T10:00:00.000Z',
    merchant: 'Swiggy',
    ...partial,
  };
}

describe('buildImportPreview', () => {
  it('maps categories and payment methods for new expenses', async () => {
    const rows = await buildImportPreview(
      [
        {
          index: 0,
          transaction: {
            id: 'upi:1',
            type: 'expense',
            date: '2026-12-10',
            amount: 120,
            merchant: 'Swiggy',
            category: 'Food & Dining',
            paymentMethod: 'UPI',
            note: 'Lunch',
          },
        },
      ],
      {
        expenses: [],
        categories: DEFAULT_CATEGORIES,
        paymentModes: DEFAULT_PAYMENT_MODES,
        aiReady: false,
      }
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].disposition).toBe('add');
    expect(rows[0].include).toBe(true);
    expect(rows[0].categoryId).toBe('cat_6');
    expect(rows[0].categoryMatchSource).toBe('alias');
    expect(rows[0].paymentModeId).toBe('pm_1');
  });

  it('skips income and previously imported ids', async () => {
    const rows = await buildImportPreview(
      [
        {
          index: 0,
          transaction: { id: 'inc:1', type: 'income', date: '2026-12-01', amount: 5000 },
        },
        {
          index: 1,
          transaction: {
            id: 'upi:old',
            type: 'expense',
            date: '2026-12-02',
            amount: 50,
            merchant: 'Cafe',
          },
        },
      ],
      {
        expenses: [expense({ id: 'e1', importId: 'upi:old', date: '2026-12-02', amount: 50 })],
        categories: DEFAULT_CATEGORIES,
        paymentModes: DEFAULT_PAYMENT_MODES,
        aiReady: false,
      }
    );

    expect(rows[0].disposition).toBe('skip_income');
    expect(rows[0].include).toBe(false);
    expect(rows[1].disposition).toBe('skip_duplicate_id');
  });

  it('flags likely duplicates as skippable', async () => {
    const rows = await buildImportPreview(
      [
        {
          index: 0,
          transaction: {
            id: 'upi:new',
            type: 'expense',
            date: '2026-12-12',
            amount: 249.5,
            merchant: 'Swiggy',
          },
        },
      ],
      {
        expenses: [expense({ id: 'e1' })],
        categories: DEFAULT_CATEGORIES,
        paymentModes: DEFAULT_PAYMENT_MODES,
        aiReady: false,
      }
    );

    expect(rows[0].disposition).toBe('skip_likely_duplicate');
    expect(rows[0].include).toBe(false);
    expect(rows[0].likelyDuplicateExpenseId).toBe('e1');
    expect(rows[0].likelyDuplicateAmount).toBe(249.5);
    expect(rows[0].likelyDuplicateLabel).toBe('Swiggy');
    expect(rows[0].issues.some(msg => msg.includes('₹'))).toBe(false);
  });

  it('uses smart suggestion when category label is missing', async () => {
    const rows = await buildImportPreview(
      [
        {
          index: 0,
          transaction: {
            id: 'upi:2',
            type: 'expense',
            date: '2026-12-09',
            amount: 80,
            merchant: 'Uber',
          },
        },
      ],
      {
        expenses: [],
        categories: DEFAULT_CATEGORIES,
        paymentModes: DEFAULT_PAYMENT_MODES,
        aiReady: false,
      }
    );

    expect(rows[0].categoryId).toBe('cat_3');
    expect(rows[0].categoryMatchSource).toBe('smart');
  });

  it('leaves category unset when label and smart suggestion both miss', async () => {
    const rows = await buildImportPreview(
      [
        {
          index: 0,
          transaction: {
            id: 'upi:unknown',
            type: 'expense',
            date: '2026-12-07',
            amount: 42,
            merchant: 'Acme Widget Co',
            category: 'Orbital Widgets',
          },
        },
      ],
      {
        expenses: [],
        categories: DEFAULT_CATEGORIES,
        paymentModes: DEFAULT_PAYMENT_MODES,
        aiReady: false,
      }
    );

    expect(rows[0].categoryId).toBeNull();
    expect(rows[0].include).toBe(false);
    expect(rows[0].issues.some(msg => /pick a category/i.test(msg))).toBe(true);
  });

  it('leaves non-INR rows unchecked by default', async () => {
    const rows = await buildImportPreview(
      [
        {
          index: 0,
          transaction: {
            id: 'usd:1',
            type: 'expense',
            date: '2026-12-06',
            amount: 20,
            currency: 'USD',
            merchant: 'Cafe',
            category: 'Dining Out',
            paymentMethod: 'UPI',
          },
        },
      ],
      {
        expenses: [],
        categories: DEFAULT_CATEGORIES,
        paymentModes: DEFAULT_PAYMENT_MODES,
        aiReady: false,
      }
    );

    expect(rows[0].disposition).toBe('add');
    expect(rows[0].include).toBe(false);
    expect(rows[0].currencyWarning).toMatch(/USD/);
  });
});

describe('previewRowsToExpenseDrafts', () => {
  it('only emits included expense rows with import metadata', async () => {
    const rows = await buildImportPreview(
      [
        {
          index: 0,
          transaction: {
            id: 'upi:keep',
            type: 'expense',
            date: '2026-12-08',
            amount: 40,
            merchant: 'Metro',
            category: 'Transport',
            paymentMethod: 'UPI',
          },
        },
        {
          index: 1,
          transaction: { id: 'inc:1', type: 'income', date: '2026-12-08', amount: 100 },
        },
      ],
      {
        expenses: [],
        categories: DEFAULT_CATEGORIES,
        paymentModes: DEFAULT_PAYMENT_MODES,
        aiReady: false,
      }
    );

    rows[0].include = false;
    const drafts = previewRowsToExpenseDrafts([
      { ...rows[0], include: true },
      rows[1],
    ]);
    expect(drafts).toHaveLength(1);
    expect(drafts[0].importId).toBe('upi:keep');
    expect(drafts[0].source).toBe('import');
    expect(drafts[0].description).toBe('Metro');

    const summary = summarizeImport(rows, 1);
    expect(summary.skippedIncome).toBe(1);
  });
});
