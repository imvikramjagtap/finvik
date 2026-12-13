import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '@/lib/storage';
import { matchCategoryByName, resolveFallbackCategory } from './matchCategory';

describe('matchCategoryByName', () => {
  it('matches exact names case-insensitively', () => {
    const result = matchCategoryByName('dining out', DEFAULT_CATEGORIES);
    expect(result.source).toBe('exact');
    expect(result.categoryId).toBe('cat_6');
  });

  it('maps Food & Dining alias to Dining Out', () => {
    const result = matchCategoryByName('Food & Dining', DEFAULT_CATEGORIES);
    expect(result.source).toBe('alias');
    expect(result.categoryId).toBe('cat_6');
    expect(result.label).toBe('Dining Out');
  });

  it('maps food to Dining Out', () => {
    const result = matchCategoryByName('food', DEFAULT_CATEGORIES);
    expect(result.source).toBe('alias');
    expect(result.categoryId).toBe('cat_6');
  });

  it('matches partial names', () => {
    const result = matchCategoryByName('Housing', DEFAULT_CATEGORIES);
    expect(result.categoryId).toBe('cat_1');
    expect(['partial', 'alias']).toContain(result.source);
  });

  it('returns none when nothing matches', () => {
    const result = matchCategoryByName('Spaceship Fuel', DEFAULT_CATEGORIES);
    expect(result.source).toBe('none');
    expect(result.categoryId).toBeNull();
  });

  it('returns none for empty labels', () => {
    expect(matchCategoryByName('', DEFAULT_CATEGORIES).source).toBe('none');
    expect(matchCategoryByName(undefined, DEFAULT_CATEGORIES).source).toBe('none');
  });

  it('does not crash on Object.prototype property names', () => {
    expect(() => matchCategoryByName('constructor', DEFAULT_CATEGORIES)).not.toThrow();
    expect(() => matchCategoryByName('__proto__', DEFAULT_CATEGORIES)).not.toThrow();
    expect(() => matchCategoryByName('toString', DEFAULT_CATEGORIES)).not.toThrow();
    expect(matchCategoryByName('constructor', DEFAULT_CATEGORIES).source).toBe('none');
  });
});

describe('resolveFallbackCategory', () => {
  it('leaves category unset when Other is missing (does not pick Housing)', () => {
    const result = resolveFallbackCategory(DEFAULT_CATEGORIES);
    expect(result.source).toBe('none');
    expect(result.categoryId).toBeNull();
  });

  it('prefers an Other category when present', () => {
    const cats = [
      ...DEFAULT_CATEGORIES,
      { id: 'cat_other', name: 'Other', budgetType: 'Want' as const },
    ];
    const result = resolveFallbackCategory(cats);
    expect(result.source).toBe('fallback');
    expect(result.categoryId).toBe('cat_other');
  });
});
