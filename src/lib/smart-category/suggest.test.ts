import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CATEGORIES } from '@/lib/storage';
import type { Expense } from '@/types';
import { l2Normalize } from './similarity';
import { suggestSmartCategory } from './suggest';
import { clearEmbeddingCache, readEmbeddingCache } from './embeddingCache';
import { setOnDeviceAiEnabled } from '@/lib/ai/preference';

const dining = l2Normalize([1, 0.05, 0]);
const transport = l2Normalize([0.05, 1, 0]);
const shopping = l2Normalize([0, 0.05, 1]);

function fakeEmbed(map: Record<string, number[]>): (texts: string[]) => Promise<number[][]> {
  return async (texts: string[]) =>
    texts.map(text => {
      const key = Object.keys(map).find(k => text.toLowerCase().includes(k.toLowerCase()));
      if (key) return map[key]!;
      return l2Normalize([0.01, 0.01, 0.01]);
    });
}

function expense(
  partial: Pick<Expense, 'id' | 'description' | 'categoryId'> & Partial<Expense>
): Expense {
  return {
    date: '2026-11-01',
    amount: 100,
    paymentModeId: 'pm_1',
    createdAt: '2026-11-01T10:00:00.000Z',
    merchant: partial.merchant ?? partial.description,
    ...partial,
  };
}

describe('suggestSmartCategory precedence', () => {
  beforeEach(() => {
    localStorage.clear();
    clearEmbeddingCache();
    setOnDeviceAiEnabled(false);
  });

  afterEach(() => {
    localStorage.clear();
    clearEmbeddingCache();
  });

  it('keeps keyword rule matches even when AI would disagree', async () => {
    const embed = fakeEmbed({
      swiggy: transport,
      Transport: transport,
    });
    const result = await suggestSmartCategory('SWIGGY BANGALORE', DEFAULT_CATEGORIES, [], {
      embed,
      aiReady: true,
    });
    expect(result.source).toBe('keyword');
    expect(result.categoryId).toBe('cat_6');
    expect(result.fromAi).toBe(false);
  });

  it('falls back to rules when AI is off', async () => {
    const embed = vi.fn(fakeEmbed({ coffee: dining }));
    const result = await suggestSmartCategory('mystery coffee shop', DEFAULT_CATEGORIES, [], {
      embed,
      aiReady: false,
    });
    expect(result.source).toBe('none');
    expect(embed).not.toHaveBeenCalled();
  });

  it('uses neighbor voting when rules miss', async () => {
    const expenses = [
      expense({ id: 'e1', description: 'Blue Bottle Coffee', categoryId: 'cat_6' }),
      expense({ id: 'e2', description: 'Cafe Latte', categoryId: 'cat_6' }),
      expense({ id: 'e3', description: 'Metro Card', categoryId: 'cat_3' }),
    ];
    const embed = fakeEmbed({
      'blue bottle': dining,
      latte: dining,
      metro: transport,
      'third wave coffee': dining,
      'Dining Out': dining,
      Transport: transport,
      Shopping: shopping,
      Groceries: shopping,
    });

    const result = await suggestSmartCategory('Third Wave Coffee', DEFAULT_CATEGORIES, expenses, {
      embed,
      aiReady: true,
      similarityThreshold: 0.3,
      minConfidence: 0.3,
      seedMinConfidence: 0.99,
    });

    expect(result.fromAi).toBe(true);
    expect(result.source).toBe('ai');
    expect(result.categoryId).toBe('cat_6');
    expect(result.confidence).toBeGreaterThan(0.3);
  });

  it('uses seed prototypes when there is no history', async () => {
    const embed = fakeEmbed({
      'airport taxi ride': transport,
      Transport: transport,
      'Dining Out': dining,
      Shopping: shopping,
      uber: transport,
      petrol: transport,
      fuel: transport,
      metro: transport,
      auto: transport,
    });

    const result = await suggestSmartCategory('airport taxi ride', DEFAULT_CATEGORIES, [], {
      embed,
      aiReady: true,
      minConfidence: 0.99,
      seedMinConfidence: 0.3,
    });

    expect(result.source).toBe('ai');
    expect(result.categoryId).toBe('cat_3');
    expect(result.fromAi).toBe(true);
  });

  it('keeps history when AI confidence is not clearly stronger', async () => {
    const expenses = [
      expense({
        id: 'e1',
        description: 'Corner Bookstore',
        merchant: 'Corner Bookstore',
        categoryId: 'cat_8',
      }),
      expense({
        id: 'e2',
        description: 'Corner Bookstore',
        merchant: 'Corner Bookstore',
        categoryId: 'cat_8',
      }),
    ];

    // String history still matches, but embeddings for the query vs past rows are orthogonal
    // so neighbor voting / seeds stay below the AI override bar.
    const embed = async (texts: string[]) =>
      texts.map(text => {
        if (text === 'Corner Bookstore') return l2Normalize([1, 0, 0]);
        if (text.toLowerCase().includes('corner')) return l2Normalize([0, 1, 0]);
        return l2Normalize([0, 0, 1]);
      });

    const result = await suggestSmartCategory('Corner Bookstore', DEFAULT_CATEGORIES, expenses, {
      embed,
      aiReady: true,
      similarityThreshold: 0.4,
      minConfidence: 0.4,
      seedMinConfidence: 0.4,
    });

    expect(result.source).toBe('history');
    expect(result.categoryId).toBe('cat_8');
    expect(result.fromAi).toBe(false);
  });

  it('returns none when AI and rules both miss', async () => {
    let n = 0;
    const embed = async (texts: string[]) =>
      texts.map(() => {
        const v = new Array(12).fill(0);
        v[n % 12] = 1;
        n += 1;
        return v;
      });

    const result = await suggestSmartCategory('ZZZ UNKNOWN VENDOR', DEFAULT_CATEGORIES, [], {
      embed,
      aiReady: true,
      similarityThreshold: 0.9,
      minConfidence: 0.9,
      seedMinConfidence: 0.9,
    });
    expect(result).toEqual({
      categoryId: null,
      source: 'none',
      confidence: 0,
      fromAi: false,
    });
  });

  it('honours AbortSignal during embedding', async () => {
    const controller = new AbortController();
    const embed = async () => {
      controller.abort();
      const err = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    };
    await expect(
      suggestSmartCategory('airport taxi', DEFAULT_CATEGORIES, [], {
        embed,
        aiReady: true,
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('caps history embeddings to maxHistory', async () => {
    clearEmbeddingCache();
    const expenses = Array.from({ length: 12 }, (_, i) =>
      expense({
        id: `e${i}`,
        description: `Shop ${i}`,
        categoryId: 'cat_8',
      })
    );
    const embed = async (texts: string[]) => texts.map(() => l2Normalize([1, 0, 0]));

    await suggestSmartCategory('Shop 0', DEFAULT_CATEGORIES, expenses, {
      embed,
      aiReady: true,
      maxHistory: 3,
      similarityThreshold: 0.1,
      minConfidence: 0.1,
      seedMinConfidence: 0.99,
    });

    const cached = readEmbeddingCache();
    expect(Object.keys(cached.expenses).length).toBeLessThanOrEqual(3);
    expect(cached.expenses.e0).toBeTruthy();
    expect(cached.expenses.e11).toBeUndefined();
  });
});
