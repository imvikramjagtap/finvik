import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AI_CATEGORY_STATS_KEY,
  clearAiCategoryStats,
  formatAiCategoryStats,
  getAiCategoryStats,
  recordAiSuggestionOutcome,
  recordAiSuggestionShown,
} from './stats';

describe('ai category stats', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('tracks shown and accepted counts locally', () => {
    recordAiSuggestionShown();
    recordAiSuggestionShown();
    recordAiSuggestionOutcome(true);
    recordAiSuggestionOutcome(false);

    expect(getAiCategoryStats()).toEqual({ accepted: 1, shown: 2 });
    expect(formatAiCategoryStats()).toBe('Suggestions accepted: 1 of 2');
  });

  it('clears stats', () => {
    recordAiSuggestionShown();
    clearAiCategoryStats();
    expect(localStorage.getItem(AI_CATEGORY_STATS_KEY)).toBeNull();
    expect(getAiCategoryStats()).toEqual({ accepted: 0, shown: 0 });
  });
});
