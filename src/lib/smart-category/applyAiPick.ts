import type { SmartCategorySuggestion } from './types';

export type AiPickState = {
  selectedCategoryId: string;
  suggestion: SmartCategorySuggestion | null;
  autoPickedCategoryId: string | null;
  categoryTouched: boolean;
};

/**
 * Apply a new AI suggestion to selection state.
 * Only AI picks (fromAi) update suggestion UI; untouched auto-picks clear when AI returns none.
 */
export function applyAiCategoryPick(
  state: AiPickState,
  result: SmartCategorySuggestion | null
): AiPickState {
  if (state.categoryTouched) {
    return {
      ...state,
      suggestion: result?.fromAi && result.categoryId ? result : null,
    };
  }

  if (!result?.fromAi || !result.categoryId) {
    const clearAuto =
      state.autoPickedCategoryId != null &&
      state.selectedCategoryId === state.autoPickedCategoryId;
    return {
      selectedCategoryId: clearAuto ? '' : state.selectedCategoryId,
      suggestion: null,
      autoPickedCategoryId: null,
      categoryTouched: false,
    };
  }

  return {
    selectedCategoryId: result.categoryId,
    suggestion: result,
    autoPickedCategoryId: result.categoryId,
    categoryTouched: false,
  };
}
