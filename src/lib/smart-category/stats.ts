export const AI_CATEGORY_STATS_KEY = 'myfintech_ai_category_stats';

export type AiCategoryStats = {
  accepted: number;
  shown: number;
};

function emptyStats(): AiCategoryStats {
  return { accepted: 0, shown: 0 };
}

export function getAiCategoryStats(): AiCategoryStats {
  try {
    const raw = localStorage.getItem(AI_CATEGORY_STATS_KEY);
    if (!raw) return emptyStats();
    const parsed = JSON.parse(raw) as Partial<AiCategoryStats>;
    const accepted = typeof parsed.accepted === 'number' ? parsed.accepted : 0;
    const shown = typeof parsed.shown === 'number' ? parsed.shown : 0;
    return {
      accepted: Math.max(0, accepted),
      shown: Math.max(0, shown),
    };
  } catch {
    return emptyStats();
  }
}

function saveStats(stats: AiCategoryStats): void {
  try {
    localStorage.setItem(AI_CATEGORY_STATS_KEY, JSON.stringify(stats));
  } catch {
    // private / blocked storage
  }
}

export function clearAiCategoryStats(): void {
  try {
    localStorage.removeItem(AI_CATEGORY_STATS_KEY);
  } catch {
    // ignore
  }
}

/** Record that an AI suggestion was presented to the user. */
export function recordAiSuggestionShown(): void {
  const stats = getAiCategoryStats();
  stats.shown += 1;
  saveStats(stats);
}

/**
 * Record the user's final choice relative to an AI suggestion.
 * Call once when the expense is saved (or confirmed), not on every tap.
 */
export function recordAiSuggestionOutcome(accepted: boolean): void {
  const stats = getAiCategoryStats();
  if (accepted) stats.accepted += 1;
  saveStats(stats);
}

export function formatAiCategoryStats(stats: AiCategoryStats = getAiCategoryStats()): string {
  return `Suggestions accepted: ${stats.accepted} of ${stats.shown}`;
}
