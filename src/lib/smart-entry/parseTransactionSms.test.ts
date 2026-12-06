import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseTransactionSms } from './rulesParser';
import { SMS_CORPUS } from './corpus';
import { parseIndianAmount, extractTransactionAmount } from './amount';
import { extractTransactionDate } from './dates';
import { classifyMessage } from './classify';
import { toLocalDateString } from '@/lib/date';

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

describe('extractTransactionAmount', () => {
  it('picks txn amount not avl bal', () => {
    const text =
      'SBI: Rs.90.00 debited from A/C XX7788 on 05-12-26 for txn at ZEITO. Avl Bal Rs.50,000.00';
    expect(extractTransactionAmount(text)).toBe(90);
  });

  it('keeps short SMS txn when Avl Bal is adjacent', () => {
    expect(extractTransactionAmount('Rs.500 debited. Avl Bal Rs.10,000')).toBe(500);
  });

  it('skips leading Avl Bal and picks the spend', () => {
    expect(
      extractTransactionAmount(
        'Avl Bal Rs.25,000. SBI: Rs.350 spent at ZOMATO from A/C XX7788 via UPI'
      )
    ).toBe(350);
  });

  it('skips leading Avl limit and picks the spend', () => {
    expect(
      extractTransactionAmount(
        'Avl limit INR 1,20,000. Card XX5566 spent INR 2,499.00 at FLIPKART'
      )
    ).toBe(2499);
  });

  it('never treats account last-4 as the amount', () => {
    expect(
      extractTransactionAmount('debited Rs.90 from a/c XX4321 at CAFE LOCAL. Avl bal Rs.9,000')
    ).toBe(90);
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

describe('classifyMessage rejects non-expenses', () => {
  it.each([
    ['HDFC: Txn of Rs.2,000 on Card XX8899 at AMAZON declined. Insufficient funds.'],
    ['PhonePe: Payment of Rs.500 to merchant@ybl failed.'],
    ['Axis: Transaction of Rs.1,200 at D MART has been reversed.'],
    ['SBI: EMI of Rs.8,500 will be auto-debited from A/C XX7788 on 10-12-26.'],
    ['ICICI: Your mandate for Rs.199 towards NETFLIX is due on 08-12-26.'],
    ['Axis Bank: Rs.1,500 is scheduled to be debited from A/c XX3344 on 12-12-26.'],
    ['Kotak: Your a/c XX9900 is to be debited for Rs.799.00 on 15-12-26 for SPOTIFY.'],
  ])('rejects %s', text => {
    expect(classifyMessage(text).kind).toBe('unknown');
  });

  it.each([
    ['HDFC Bank: Rs.199.00 has been auto-debited from a/c XX4321 for NETFLIX on 05-12-26.'],
    ['SBI: Rs.499.00 successfully auto-debited from A/C XX7788 for HOTSTAR on 05-12-26.'],
    ['Axis: auto-debited Rs.99 from XX3344 for YOUTUBE on 05Dec26'],
  ])('keeps completed auto-debit as expense: %s', text => {
    expect(classifyMessage(text).kind).toBe('expense');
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

describe('parseTransactionSms date fallback', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('falls back to today in local time when SMS has no date', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 18, 9, 30, 0));
    const result = parseTransactionSms(
      'HDFC Bank: Rs.120.00 debited from a/c XX4321 to VPA chai@okhdfcbank. Avl bal Rs.1,000.00',
      new Date()
    );
    expect(result.kind).toBe('expense');
    expect(result.date).toBe(toLocalDateString(new Date()));
    expect(result.date).toBe('2026-03-18');
  });
});
