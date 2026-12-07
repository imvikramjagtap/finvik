import { cosineSimilarity } from './similarity';

export interface NeighborCandidate {
  categoryId: string;
  vector: number[];
}

export interface VoteResult {
  categoryId: string;
  confidence: number;
  neighborCount: number;
  avgSimilarity: number;
}

export interface VoteOptions {
  /** Minimum cosine similarity for a neighbor to vote. */
  similarityThreshold?: number;
  /** Max neighbors considered after filtering. */
  topK?: number;
  /** Minimum confidence (winning share × avg similarity) to accept. */
  minConfidence?: number;
}

export const DEFAULT_SIMILARITY_THRESHOLD = 0.42;
export const DEFAULT_TOP_K = 5;
export const DEFAULT_MIN_CONFIDENCE = 0.48;

/**
 * k-NN category voting over normalized (or near-normalized) embedding vectors.
 * Confidence = (winning weighted votes / total weight) * average similarity of voters for that category.
 */
export function voteCategoryByNeighbors(
  query: number[],
  candidates: NeighborCandidate[],
  options: VoteOptions = {}
): VoteResult | null {
  const similarityThreshold = options.similarityThreshold ?? DEFAULT_SIMILARITY_THRESHOLD;
  const topK = options.topK ?? DEFAULT_TOP_K;
  const minConfidence = options.minConfidence ?? DEFAULT_MIN_CONFIDENCE;

  if (query.length === 0 || candidates.length === 0) return null;

  const scored = candidates
    .map(c => ({
      categoryId: c.categoryId,
      similarity: cosineSimilarity(query, c.vector),
    }))
    .filter(s => s.similarity >= similarityThreshold)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);

  if (scored.length === 0) return null;

  const weights = new Map<string, { weight: number; simSum: number; count: number }>();
  let totalWeight = 0;

  for (const s of scored) {
    const w = Math.max(0, s.similarity);
    totalWeight += w;
    const prev = weights.get(s.categoryId) ?? { weight: 0, simSum: 0, count: 0 };
    prev.weight += w;
    prev.simSum += s.similarity;
    prev.count += 1;
    weights.set(s.categoryId, prev);
  }

  if (totalWeight <= 0) return null;

  let bestId: string | null = null;
  let bestWeight = -1;
  let bestAvgSim = 0;
  let bestCount = 0;

  for (const [id, info] of weights) {
    if (info.weight > bestWeight) {
      bestId = id;
      bestWeight = info.weight;
      bestAvgSim = info.simSum / info.count;
      bestCount = info.count;
    }
  }

  if (!bestId) return null;

  const share = bestWeight / totalWeight;
  const confidence = share * bestAvgSim;
  if (confidence < minConfidence) return null;

  return {
    categoryId: bestId,
    confidence,
    neighborCount: bestCount,
    avgSimilarity: bestAvgSim,
  };
}

export interface PrototypeCandidate {
  categoryId: string;
  vector: number[];
}

export interface PrototypeMatch {
  categoryId: string;
  confidence: number;
  similarity: number;
}

export const DEFAULT_SEED_MIN_SIMILARITY = 0.38;
export const DEFAULT_SEED_MIN_CONFIDENCE = 0.4;

/** Cold-start: pick the closest category prototype when above threshold. */
export function matchCategoryPrototype(
  query: number[],
  prototypes: PrototypeCandidate[],
  options: {
    minSimilarity?: number;
    minConfidence?: number;
  } = {}
): PrototypeMatch | null {
  const minSimilarity = options.minSimilarity ?? DEFAULT_SEED_MIN_SIMILARITY;
  const minConfidence = options.minConfidence ?? DEFAULT_SEED_MIN_CONFIDENCE;

  let best: PrototypeMatch | null = null;
  for (const p of prototypes) {
    const similarity = cosineSimilarity(query, p.vector);
    if (similarity < minSimilarity) continue;
    const confidence = similarity;
    if (confidence < minConfidence) continue;
    if (!best || confidence > best.confidence) {
      best = { categoryId: p.categoryId, confidence, similarity };
    }
  }
  return best;
}
