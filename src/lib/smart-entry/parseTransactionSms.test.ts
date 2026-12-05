import { describe, it, expect } from 'vitest';
import { parseTransactionSms } from './rulesParser';
import { SMS_CORPUS } from './corpus';
import { parseIndianAmount, extractTransactionAmount } from './amount';
import { extractTransactionDate } from './dates';

const NOW = new Date(2026, 11, 5, 12, 0, 0); // 5 Dec 2026

describe('parseIndianAmount', () => {
  it.each([
    ['1,234.50', 1234.5],
    ['1,25,000', 125000],
    ['99.99', 99.99],
    ['0', null],
    ['', null],
  ])('parses %s', (raw, expected) => {
    expect(parseIndianAmount(raw)).toBe(expected);
  });
});

describe('extractTransactionAmount avoids balance', () => {
  it('picks txn amount not avl bal', () => {
    const text =
      'SBI: Rs.90.00 debited from A/C XX7788 on 05-12-26 for txn at ZEITO. Avl Bal Rs.50,000.00';
    expect(extractTransactionAmount(text)).toBe(90);
  });
});

describe('extractTransactionDate', () => {
  it.each([
    ['on 05-12-26', '2026-12-05'],
    ['on 05/12/2026', '2026-12-05'],
    ['on 05Dec26', '2026-12-05'],
    ['on 05-Dec-2026', '2026-12-05'],
    ['on 5 Dec', '2026-12-05'],
  ])('parses %s', (fragment, expected) => {
    expect(extractTransactionDate(`paid ${fragment}`, NOW)).toBe(expected);
  });
});

describe('parseTransactionSms corpus', () => {
  it(`covers at least 40 synthetic cases (have ${SMS_CORPUS.length})`, () => {
    expect(SMS_CORPUS.length).toBeGreaterThanOrEqual(40);
  });

  it.each(SMS_CORPUS.map(c => [c.id, c] as const))('%s', (_id, c) => {
    const result = parseTransactionSms(c.text, NOW);
    expect(result.kind).toBe(c.expect.kind);

    if (c.expect.kind === 'expense') {
      if (c.expect.amount != null) {
        expect(result.amount).toBe(c.expect.amount);
      }
      if (c.expect.merchantIncludes) {
        expect(result.merchant?.toLowerCase()).toContain(
          c.expect.merchantIncludes.toLowerCase()
        );
      }
      if (c.expect.paymentMode) {
        expect(result.paymentMode).toBe(c.expect.paymentMode);
      }
      if (c.expect.accountLast4) {
        expect(result.accountLast4).toBe(c.expect.accountLast4);
      }
      if (c.expect.date) {
        expect(result.date).toBe(c.expect.date);
      }
      expect(result.confidence).toBeGreaterThan(0.5);
    }

    if (c.expect.kind === 'credit') {
      expect(result.message).toMatch(/money received/i);
    }

    expect(result.raw).toBe(c.text.trim());
  });
});
