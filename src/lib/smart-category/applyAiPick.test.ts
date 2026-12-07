import { describe, expect, it } from 'vitest';
import { applyAiCategoryPick } from './applyAiPick';

describe('applyAiCategoryPick', () => {
  it('clears an untouched auto-pick when AI returns none', () => {
    const next = applyAiCategoryPick(
      {
        selectedCategoryId: 'cat_6',
        suggestion: {
          categoryId: 'cat_6',
          source: 'ai',
          confidence: 0.7,
          fromAi: true,
        },
        autoPickedCategoryId: 'cat_6',
        categoryTouched: false,
      },
      { categoryId: null, source: 'none', confidence: 0, fromAi: false }
    );
    expect(next.selectedCategoryId).toBe('');
    expect(next.suggestion).toBeNull();
    expect(next.autoPickedCategoryId).toBeNull();
  });

  it('updates an untouched auto-pick when AI returns a different category', () => {
    const next = applyAiCategoryPick(
      {
        selectedCategoryId: 'cat_6',
        suggestion: {
          categoryId: 'cat_6',
          source: 'ai',
          confidence: 0.7,
          fromAi: true,
        },
        autoPickedCategoryId: 'cat_6',
        categoryTouched: false,
      },
      {
        categoryId: 'cat_3',
        source: 'ai',
        confidence: 0.8,
        fromAi: true,
      }
    );
    expect(next.selectedCategoryId).toBe('cat_3');
    expect(next.autoPickedCategoryId).toBe('cat_3');
    expect(next.suggestion?.categoryId).toBe('cat_3');
  });

  it('does not change selection after the user touched the category (Next/Enter)', () => {
    const next = applyAiCategoryPick(
      {
        selectedCategoryId: 'cat_6',
        suggestion: {
          categoryId: 'cat_6',
          source: 'ai',
          confidence: 0.7,
          fromAi: true,
        },
        autoPickedCategoryId: 'cat_6',
        categoryTouched: true,
      },
      {
        categoryId: 'cat_3',
        source: 'ai',
        confidence: 0.9,
        fromAi: true,
      }
    );
    expect(next.selectedCategoryId).toBe('cat_6');
    expect(next.suggestion?.categoryId).toBe('cat_3');
  });

  it('ignores non-AI rule results for suggestion UI', () => {
    const next = applyAiCategoryPick(
      {
        selectedCategoryId: '',
        suggestion: null,
        autoPickedCategoryId: null,
        categoryTouched: false,
      },
      {
        categoryId: 'cat_6',
        source: 'keyword',
        confidence: 1,
        fromAi: false,
      }
    );
    expect(next.selectedCategoryId).toBe('');
    expect(next.suggestion).toBeNull();
  });
});
