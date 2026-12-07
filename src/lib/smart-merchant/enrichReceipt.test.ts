import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Expense } from '@/types';
import { parseReceiptOcr } from '@/lib/smart-entry';
import { clearEmbeddingCache } from '@/lib/smart-category/embeddingCache';
import { setOnDeviceAiEnabled } from '@/lib/ai/preference';
import { l2Normalize } from '@/lib/smart-category/similarity';
import { enrichReceiptMerchant } from './enrichReceipt';

const zomato = l2Normalize([1, 0, 0]);
const other = l2Normalize([0, 0, 1]);

function fakeEmbed(map: Record<string, number[]>): (texts: string[]) => Promise<number[][]> {
  return async (texts: string[]) =>
    texts.map(text => {
      const key = Object.keys(map).find(k => text.toLowerCase().includes(k.toLowerCase()));
      if (key) return map[key]!;
      return other;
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

const GARBLED_RECEIPT = `Zomat0 Foods
12th Main, Indiranagar
GSTIN 29AAAAA0000A1Z5
Item A 100.00
Grand Total Rs.420.00
`;

describe('enrichReceiptMerchant', () => {
  beforeEach(() => {
    localStorage.clear();
    clearEmbeddingCache();
    setOnDeviceAiEnabled(false);
  });

  afterEach(() => {
    localStorage.clear();
    clearEmbeddingCache();
  });

  it('parity: AI off leaves OCR merchant unchanged and skips embed', async () => {
    const embed = vi.fn(fakeEmbed({ Zomato: zomato }));
    const parsed = parseReceiptOcr(GARBLED_RECEIPT, new Date('2026-12-05T12:00:00'));
    const enriched = await enrichReceiptMerchant(parsed, {
      embed,
      aiReady: false,
      expenses: [expense({ id: '1', description: 'Zomato', merchant: 'Zomato' })],
    });
    expect(embed).not.toHaveBeenCalled();
    expect(enriched.merchantFromAi).toBe(false);
    expect(enriched.merchant).toBe(parsed.merchant);
    expect(enriched.amount).toBe(parsed.amount);
  });

  it('maps garbled OCR merchant to a known merchant without changing amount', async () => {
    const parsed = parseReceiptOcr(GARBLED_RECEIPT, new Date('2026-12-05T12:00:00'));
    expect(parsed.amount).toBe(420);
    expect(parsed.merchant?.toLowerCase()).toContain('zomat');

    const enriched = await enrichReceiptMerchant(parsed, {
      embed: fakeEmbed({ Zomato: zomato, Zomat0: zomato }),
      aiReady: true,
      expenses: [expense({ id: '1', description: 'Zomato', merchant: 'Zomato' })],
    });

    expect(enriched.amount).toBe(420);
    expect(enriched.merchant).toBe('Zomato');
    expect(enriched.merchantFromAi).toBe(true);
  });

  it('does not replace a confident OCR merchant', async () => {
    const clean = `Zomato Foods
Koramangala
Grand Total Rs.420.00
`;
    const embed = vi.fn(fakeEmbed({ Zomato: zomato }));
    const parsed = parseReceiptOcr(clean, new Date('2026-12-05T12:00:00'));
    expect(parsed.merchant?.toLowerCase()).toContain('zomato');

    const enriched = await enrichReceiptMerchant(parsed, {
      embed,
      aiReady: true,
      expenses: [expense({ id: '1', description: 'Zomato', merchant: 'Zomato' })],
    });

    expect(embed).not.toHaveBeenCalled();
    expect(enriched.merchantFromAi).toBe(false);
    expect(enriched.merchant).toBe(parsed.merchant);
    expect(enriched.amount).toBe(420);
  });

  it('keeps OCR text when there is no confident match', async () => {
    const parsed = parseReceiptOcr(GARBLED_RECEIPT, new Date('2026-12-05T12:00:00'));
    const bookstore = l2Normalize([0, 1, 0]);
    const embed = async (texts: string[]) =>
      texts.map(text => {
        if (/corner|bookstore/i.test(text)) return bookstore;
        // Unrelated query gets an orthogonal vector so cosine stays low.
        return zomato;
      });

    const enriched = await enrichReceiptMerchant(parsed, {
      embed,
      aiReady: true,
      expenses: [
        expense({
          id: '1',
          description: 'Corner Bookstore',
          merchant: 'Corner Bookstore',
          categoryId: 'cat_8',
        }),
      ],
      fuzzyThreshold: 0.99,
      embeddingThreshold: 0.85,
    });

    expect(enriched.merchantFromAi).toBe(false);
    expect(enriched.merchant).toBe(parsed.merchant);
    expect(enriched.amount).toBe(parsed.amount);
  });
});
