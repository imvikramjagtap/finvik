import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Expense } from '@/types';
import { l2Normalize } from '@/lib/smart-category/similarity';
import { clearEmbeddingCache } from '@/lib/smart-category/embeddingCache';
import { setOnDeviceAiEnabled } from '@/lib/ai/preference';
import { buildKnownMerchants, MAX_KNOWN_MERCHANTS } from './knownMerchants';
import {
  ensureMerchantEmbeddings,
  resolveBestMerchant,
  resolveMerchant,
  SHORT_BRAND_EMBEDDING_THRESHOLD,
} from './resolve';
import { readEmbeddingCache } from '@/lib/smart-category/embeddingCache';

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

  it('caps known merchants at MAX_KNOWN_MERCHANTS', () => {
    const expenses = Array.from({ length: MAX_KNOWN_MERCHANTS + 40 }, (_, i) =>
      expense({
        id: `e${i}`,
        description: `Shop ${i}`,
        merchant: `Shop ${i}`,
      })
    );
    const known = buildKnownMerchants(expenses);
    expect(known).toHaveLength(MAX_KNOWN_MERCHANTS);
    expect(known[0]?.name).toBe('Shop 0');
  });

  it('applies a stricter embedding cut for short brand candidates', async () => {
    const expenses = [expense({ id: '1', description: 'Uber', merchant: 'Uber' })];
    // ~0.71 cosine clears the default 0.72 floor barely fails it; stays under short-brand 0.82.
    const mid = l2Normalize([0.7, 0.7, 0]);
    const uber = l2Normalize([1, 0, 0]);
    const embed = async (texts: string[]) =>
      texts.map(text => (/uber/i.test(text) ? uber : mid));

    const hit = await resolveMerchant('Lyft', expenses, {
      embed,
      aiReady: true,
      fuzzyThreshold: 0.99,
      embeddingThreshold: 0.7,
    });
    expect(SHORT_BRAND_EMBEDDING_THRESHOLD).toBeGreaterThan(0.72);
    expect(hit.merchant).toBeNull();
  });

  it('ensureMerchantEmbeddings writes only when new vectors appear', async () => {
    const known = [{ name: 'Zomato', key: 'zomato' }];
    const embed = vi.fn(async () => [zomato]);

    await ensureMerchantEmbeddings(known, embed);
    expect(embed).toHaveBeenCalledTimes(1);
    expect(Object.keys(readEmbeddingCache().merchants)).toEqual(['zomato']);

    embed.mockClear();
    await ensureMerchantEmbeddings(known, embed);
    expect(embed).not.toHaveBeenCalled();
  });

  it('hoists merchant embeddings once across resolveBestMerchant candidates', async () => {
    const expenses = [
      expense({ id: '1', description: 'Zomato', merchant: 'Zomato' }),
      expense({ id: '2', description: 'Swiggy', merchant: 'Swiggy' }),
    ];
    const embed = vi.fn(fakeEmbed({ Zomato: zomato, Swiggy: swiggy, alpha: other, beta: other }));
    await resolveBestMerchant(['alpha mystery', 'beta mystery'], expenses, {
      embed,
      aiReady: true,
      fuzzyThreshold: 0.99,
      embeddingThreshold: 0.99,
    });
    // Known merchants embedded once (batched), plus one query embed per unresolved candidate.
    const knownEmbedCalls = embed.mock.calls.filter(
      call =>
        Array.isArray(call[0]) &&
        call[0].some((t: string) => /zomato|swiggy/i.test(t))
    );
    expect(knownEmbedCalls.length).toBe(1);
  });
});
