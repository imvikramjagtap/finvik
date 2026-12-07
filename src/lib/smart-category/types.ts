export type CategorySuggestionSource = 'keyword' | 'history' | 'ai' | 'none';

export interface SmartCategorySuggestion {
  categoryId: string | null;
  source: CategorySuggestionSource;
  /** 0–1 when source is ai; 1 for keyword; ~0.6 for history; 0 for none. */
  confidence: number;
  /** True when the AI path produced this suggestion. */
  fromAi: boolean;
}
