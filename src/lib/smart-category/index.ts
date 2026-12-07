export { cosineSimilarity, meanVector, l2Normalize } from './similarity';
export {
  voteCategoryByNeighbors,
  matchCategoryPrototype,
  DEFAULT_SIMILARITY_THRESHOLD,
  DEFAULT_TOP_K,
  DEFAULT_MIN_CONFIDENCE,
  DEFAULT_SEED_MIN_SIMILARITY,
  DEFAULT_SEED_MIN_CONFIDENCE,
} from './vote';
export type { NeighborCandidate, VoteResult, PrototypeCandidate, PrototypeMatch } from './vote';
export { CATEGORY_SEED_PHRASES, seedTextsForCategory } from './seeds';
export {
  EMBEDDING_CACHE_KEY,
  EMBEDDING_CACHE_FORMAT,
  MAX_CACHED_EXPENSES,
  clearEmbeddingCache,
  readEmbeddingCache,
  writeEmbeddingCache,
  getCachedExpenseVector,
  setCachedExpenseVectors,
  getCachedSeedVector,
  setCachedSeedVectors,
  pruneExpenseEmbeddings,
  seedCacheKey,
  decodeExpenseVector,
  decodeSeedVector,
  decodeMerchantVector,
  setCachedMerchantVectors,
} from './embeddingCache';
export {
  AI_CATEGORY_STATS_KEY,
  getAiCategoryStats,
  clearAiCategoryStats,
  recordAiSuggestionShown,
  recordAiSuggestionOutcome,
  formatAiCategoryStats,
} from './stats';
export type { AiCategoryStats } from './stats';
export { suggestSmartCategory, AI_OVERRIDE_HISTORY_MIN, HISTORY_CONFIDENCE } from './suggest';
export type { EmbedFn, SuggestSmartCategoryOptions } from './suggest';
export type { SmartCategorySuggestion, CategorySuggestionSource } from './types';
export { applyAiCategoryPick } from './applyAiPick';
export type { AiPickState } from './applyAiPick';
