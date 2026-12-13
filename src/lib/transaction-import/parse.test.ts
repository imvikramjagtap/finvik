import { describe, expect, it } from 'vitest';
import { parseFinvikImport, validateImportTransaction } from './parse';

const sample = {
  finvikImport: 1,
  source: 'email-expenses-bot',
  createdAt: '2026-12-13T13:45:00+05:30',
  transactions: [
    {
      id: 'upi:412345678901',
      type: 'expense',
      date: '2026-12-12',
      amount: 249.5,
      currency: 'INR',
      merchant: 'Swiggy',
      category: 'Food & Dining',
      paymentMethod: 'UPI',
      note: 'Dinner order',
    },
  ],
};

describe('parseFinvikImport', () => {
  it('parses a valid v1 file', () => {
    const result = parseFinvikImport(JSON.stringify(sample));
    expect(result.ok).toBe(true);
    expect(result.fileErrors).toEqual([]);
    expect(result.validTransactions).toHaveLength(1);
    expect(result.validTransactions[0].transaction.merchant).toBe('Swiggy');
    expect(result.validTransactions[0].transaction.currency).toBe('INR');
  });

  it('rejects invalid JSON with a clear message', () => {
    const result = parseFinvikImport('{ not json');
    expect(result.ok).toBe(false);
    expect(result.fileErrors[0]).toMatch(/not valid JSON/i);
  });

  it('rejects the wrong finvikImport version', () => {
    const result = parseFinvikImport(JSON.stringify({ ...sample, finvikImport: 99 }));
    expect(result.ok).toBe(false);
    expect(result.fileErrors[0]).toMatch(/Unsupported import version/);
  });

  it('rejects a missing transactions array', () => {
    const result = parseFinvikImport(JSON.stringify({ finvikImport: 1 }));
    expect(result.ok).toBe(false);
    expect(result.fileErrors[0]).toMatch(/transactions/);
  });

  it('keeps valid rows when some rows are bad', () => {
    const result = parseFinvikImport(
      JSON.stringify({
        finvikImport: 1,
        transactions: [
          sample.transactions[0],
          { id: 'bad', type: 'expense', date: 'not-a-date', amount: -5 },
          {
            id: 'upi:999',
            type: 'income',
            date: '2026-12-11',
            amount: 100,
          },
        ],
      })
    );
    expect(result.ok).toBe(true);
    expect(result.validTransactions).toHaveLength(2);
    expect(result.rowIssues.some(i => i.severity === 'error')).toBe(true);
    expect(result.validTransactions.map(v => v.transaction.id)).toEqual([
      'upi:412345678901',
      'upi:999',
    ]);
  });

  it('rejects duplicate ids within the same file', () => {
    const result = parseFinvikImport(
      JSON.stringify({
        finvikImport: 1,
        transactions: [sample.transactions[0], { ...sample.transactions[0], amount: 10 }],
      })
    );
    expect(result.validTransactions).toHaveLength(1);
    expect(result.rowIssues.some(i => /duplicate id/i.test(i.message))).toBe(true);
  });

  it('defaults currency to INR and warns on non-INR', () => {
    const noCurrency = validateImportTransaction(
      { id: 'a', type: 'expense', date: '2026-01-01', amount: 10 },
      0
    );
    expect(noCurrency.transaction?.currency).toBe('INR');

    const usd = validateImportTransaction(
      { id: 'b', type: 'expense', date: '2026-01-01', amount: 10, currency: 'USD' },
      1
    );
    expect(usd.transaction?.currency).toBe('USD');
    expect(usd.issues.some(i => i.severity === 'warning' && /USD/.test(i.message))).toBe(true);
  });

  it('rejects zero and non-finite amounts', () => {
    expect(validateImportTransaction({ id: 'a', type: 'expense', date: '2026-01-01', amount: 0 }, 0).transaction).toBeUndefined();
    expect(
      validateImportTransaction({ id: 'a', type: 'expense', date: '2026-01-01', amount: Number.NaN }, 0).transaction
    ).toBeUndefined();
  });

  it('rejects impossible calendar dates', () => {
    const result = validateImportTransaction(
      { id: 'a', type: 'expense', date: '2026-02-31', amount: 10 },
      0
    );
    expect(result.transaction).toBeUndefined();
  });
});
