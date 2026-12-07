import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Expense } from '@/types';
import { parseTransactionSms } from '@/lib/smart-entry';
import { clearEmbeddingCache } from '@/lib/smart-category/embeddingCache';
import { setOnDeviceAiEnabled } from '@/lib/ai/preference';
import { l2Normalize } from '@/lib/smart-category/similarity';
import { AiFallbackSmsParser, enrichSmsMerchant, parseTransactionSmsWithAi } from './enrichSms';

const zomato = l2Normalize([1, 0, 0]);

function fakeEmbed(map: Record<string, number[]>): (texts: string[]) => Promise<number[][]> {
  return async (texts: string[]) =>
    texts.map(text => {
      const key = Object.keys(map).find(k => text.toLowerCase().includes(k.toLowerCase()));
      if (key) return map[key]!;
      return l2Normalize([0.01, 0.01, 0.01]);
    });
}

function expense(partial: Partial<Expense> & Pick<Expense, 'id' | 'description'>): Expense {
  return {
    date: '2026-11-01',
    amount: 100,
    categoryId: 'cat_6',
    paymentModeId: 'pm_1',
    createdAt: '2026-11-01T10:00:00.000Z',
    merchant: partial.merchant ?? partial.description,
    ...partial,
  };
}

/** Synthetic SMS where rules miss a clean merchant (no to/at/VPA name). */
const HARD_SMS =
  'SBI: INR 420.00 debited from A/c X1234 on 05-12-26. UPI Ref 998877665544. Info: P2M/ZOMATO*ORDER.';

describe('enrichSmsMerchant', () => {
  beforeEach(() => {
    localStorage.clear();
    clearEmbeddingCache();
    setOnDeviceAiEnabled(false);
  });

  afterEach(() => {
    localStorage.clear();
    clearEmbeddingCache();
  });

  it('parity: toggle off matches rules parse exactly and never calls embed', async () => {
    const embed = vi.fn(fakeEmbed({ Zomato: zomato }));
    const text =
      'HDFC Bank: Rs.350.00 debited from a/c XX7788 on 05-12-26 to VPA zomato@oksbi via UPI.';
    const rules = parseTransactionSms(text, new Date('2026-12-05T12:00:00'));
    const enriched = await enrichSmsMerchant(rules, {
      embed,
      aiReady: false,
      expenses: [expense({ id: '1', description: 'Zomato', merchant: 'Zomato' })],
    });

    expect(embed).not.toHaveBeenCalled();
    expect(enriched.merchantFromAi).toBe(false);
    expect(enriched.amount).toBe(rules.amount);
    expect(enriched.merchant).toBe(rules.merchant);
    expect(enriched.kind).toBe(rules.kind);
    expect(enriched.confidence).toBe(rules.confidence);
  });

  it('never changes amount when AI fills merchant from spans', async () => {
    const expenses = [expense({ id: '1', description: 'Zomato', merchant: 'Zomato' })];
    const rules = parseTransactionSms(HARD_SMS, new Date('2026-12-05T12:00:00'));
    expect(rules.kind).toBe('expense');
    expect(rules.amount).toBe(420);

    const enriched = await enrichSmsMerchant(rules, {
      embed: fakeEmbed({ Zomato: zomato, ZOMATO: zomato }),
      aiReady: true,
      expenses,
    });

    expect(enriched.amount).toBe(420);
    expect(enriched.amount).toBe(rules.amount);
    expect(enriched.kind).toBe('expense');
    expect(enriched.merchantFromAi).toBe(true);
    expect(enriched.merchant?.toLowerCase()).toContain('zomato');
  });

  it('rejects stay rule-only (credit never enriched)', async () => {
    const credit =
      'HDFC Bank: Rs.5,000.00 credited to a/c XX4321 on 05-12-26 by NEFT from ACME CORP.';
    const embed = vi.fn(fakeEmbed({ ACME: zomato }));
    const enriched = await parseTransactionSmsWithAi(credit, new Date('2026-12-05T12:00:00'), {
      embed,
      aiReady: true,
      expenses: [expense({ id: '1', description: 'ACME', merchant: 'ACME' })],
    });
    expect(enriched.kind).toBe('credit');
    expect(enriched.merchantFromAi).toBe(false);
    expect(embed).not.toHaveBeenCalled();
  });

  it('AiFallbackSmsParser.parse stays sync rules-only', () => {
    const parser = new AiFallbackSmsParser();
    const text =
      'HDFC Bank: Rs.350.00 debited from a/c XX7788 on 05-12-26 to VPA zomato@oksbi via UPI.';
    const a = parser.parse(text, new Date('2026-12-05T12:00:00'));
    const b = parseTransactionSms(text, new Date('2026-12-05T12:00:00'));
    expect(a).toEqual(b);
  });

  it('does not replace a confident rule merchant', async () => {
    const embed = vi.fn(fakeEmbed({ Zomato: zomato }));
    const text =
      'HDFC Bank: Rs.350.00 debited from a/c XX7788 on 05-12-26 to VPA zomato@oksbi via UPI.';
    const rules = parseTransactionSms(text, new Date('2026-12-05T12:00:00'));
    expect(rules.merchant).toBeTruthy();

    const enriched = await enrichSmsMerchant(rules, {
      embed,
      aiReady: true,
      expenses: [expense({ id: '1', description: 'Zomato', merchant: 'Zomato' })],
    });

    expect(embed).not.toHaveBeenCalled();
    expect(enriched.merchantFromAi).toBe(false);
    expect(enriched.merchant).toBe(rules.merchant);
    expect(enriched.amount).toBe(rules.amount);
  });
});
