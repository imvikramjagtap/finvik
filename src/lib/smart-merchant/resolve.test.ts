import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Expense } from '@/types';
import { l2Normalize } from '@/lib/smart-category/similarity';
import { clearEmbeddingCache } from '@/lib/smart-category/embeddingCache';
import { setOnDeviceAiEnabled } from '@/lib/ai/preference';
import { buildKnownMerchants } from './knownMerchants';
import { resolveBestMerchant, resolveMerchant } from './resolve';

const zomato = l2Normalize([1, 0.02, 0]);
const swiggy = l2Normalize([0.02, 1, 0]);
const other = l2Normalize([0.01, 0.01, 1]);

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

describe('resolveMerchant', () => {
  beforeEach(() => {
    localStorage.clear();
    clearEmbeddingCache();
    setOnDeviceAiEnabled(false);
  });

  afterEach(() => {
    localStorage.clear();
    clearEmbeddingCache();
  });

  it('builds deduped known merchants from recent expenses', () => {
    const expenses = [
      expense({ id: '1', description: 'Zomato', merchant: 'Zomato' }),
      expense({ id: '2', description: 'zomato order', merchant: 'Zomato' }),
      expense({ id: '3', description: 'Swiggy', merchant: 'Swiggy' }),
    ];
    const known = buildKnownMerchants(expenses);
    expect(known.map(k => k.name)).toEqual(['Zomato', 'Swiggy']);
  });

  it('prefers fuzzy match and does not call embed when conclusive', async () => {
    const embed = vi.fn(fakeEmbed({ zomat: zomato, Zomato: zomato }));
    const expenses = [expense({ id: '1', description: 'Zomato', merchant: 'Zomato' })];
    const hit = await resolveMerchant('Zomat0', expenses, { embed, aiReady: true });
    expect(hit.merchant).toBe('Zomato');
    expect(hit.source).toBe('fuzzy');
    expect(embed).not.toHaveBeenCalled();
  });

  it('uses embeddings when fuzzy is inconclusive', async () => {
    const expenses = [
      expense({ id: '1', description: 'Zomato Bangalore', merchant: 'Zomato' }),
      expense({ id: '2', description: 'Swiggy Hub', merchant: 'Swiggy' }),
    ];
    const embed = fakeEmbed({
      Zomato: zomato,
      Swiggy: swiggy,
      'food delivery brand nearby': zomato,
    });
    const hit = await resolveMerchant('food delivery brand nearby', expenses, {
      embed,
      aiReady: true,
      embeddingThreshold: 0.5,
      fuzzyThreshold: 0.99,
    });
    expect(hit.fromAi).toBe(true);
    expect(hit.source).toBe('embedding');
    expect(hit.merchant).toBe('Zomato');
    expect(hit.score).toBeGreaterThanOrEqual(0.5);
  });

  it('returns nothing below the embedding threshold', async () => {
    const expenses = [expense({ id: '1', description: 'Zomato', merchant: 'Zomato' })];
    const embed = fakeEmbed({ Zomato: zomato, mystery: other });
    const hit = await resolveMerchant('mystery shop xyz', expenses, {
      embed,
      aiReady: true,
      embeddingThreshold: 0.95,
      fuzzyThreshold: 0.99,
    });
    expect(hit.merchant).toBeNull();
    expect(hit.source).toBe('none');
  });

  it('parity: AI off skips embed with no delay work', async () => {
    const embed = vi.fn(fakeEmbed({ Zomato: zomato }));
    const expenses = [expense({ id: '1', description: 'Zomato', merchant: 'Zomato' })];
    const hit = await resolveMerchant('Zomat0', expenses, { embed, aiReady: false });
    expect(hit.merchant).toBeNull();
    expect(embed).not.toHaveBeenCalled();
  });

  it('picks the best span across candidates', async () => {
    const expenses = [expense({ id: '1', description: 'Swiggy', merchant: 'Swiggy' })];
    const embed = vi.fn(fakeEmbed({ Swiggy: swiggy, noise: other }));
    const hit = await resolveBestMerchant(['noise token', 'Sw1ggy'], expenses, {
      embed,
      aiReady: true,
    });
    expect(hit.merchant).toBe('Swiggy');
    expect(hit.source).toBe('fuzzy');
  });
});
