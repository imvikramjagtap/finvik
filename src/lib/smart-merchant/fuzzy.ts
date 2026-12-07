import { normalizeMerchantKey, normalizeMerchantKeyVariants } from './normalize';
import type { KnownMerchant, MerchantMatch } from './types';

/** Accept fuzzy hits at or above this similarity (0–1). */
export const DEFAULT_FUZZY_THRESHOLD = 0.86;

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (curr[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j] ?? 0;
  }

  return prev[b.length] ?? 0;
}

const MIN_CONTAINMENT_LEN = 5;
const MIN_CONTAINMENT_RATIO = 0.75;

/** Token-boundary containment: shorter must appear as whole word(s) in longer. */
function hasTokenBoundaryContainment(shorter: string, longer: string): boolean {
  if (!shorter || !longer || shorter.length < MIN_CONTAINMENT_LEN) return false;
  if (shorter.length / longer.length < MIN_CONTAINMENT_RATIO) return false;
  const re = new RegExp(`(?:^|\\s)${escapeRegExp(shorter)}(?:\\s|$)`);
  return re.test(longer);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pairSimilarity(left: string, right: string): number {
  if (!left || !right) return 0;
  if (left === right) return 1;

  if (left.length <= right.length && hasTokenBoundaryContainment(left, right)) {
    return 0.94;
  }
  if (right.length < left.length && hasTokenBoundaryContainment(right, left)) {
    return 0.92;
  }

  const dist = levenshtein(left, right);
  const maxLen = Math.max(left.length, right.length);
  if (maxLen === 0) return 0;
  return 1 - dist / maxLen;
}

/** Similarity in [0, 1] from edit distance, with exact / containment bonuses. */
export function stringSimilarity(a: string, b: string): number {
  const leftVariants = normalizeMerchantKeyVariants(a);
  const rightVariants = normalizeMerchantKeyVariants(b);
  if (leftVariants.length === 0 || rightVariants.length === 0) return 0;

  let best = 0;
  for (const left of leftVariants) {
    for (const right of rightVariants) {
      best = Math.max(best, pairSimilarity(left, right));
    }
  }
  return best;
}

/**
 * Cheap normalized / fuzzy match against known merchants.
 * Returns the best hit at or above threshold, or null.
 */
export function fuzzyMatchMerchant(
  candidate: string,
  known: KnownMerchant[],
  threshold: number = DEFAULT_FUZZY_THRESHOLD
): MerchantMatch | null {
  const needle = normalizeMerchantKey(candidate);
  if (!needle || known.length === 0) return null;

  let best: MerchantMatch | null = null;

  for (const entry of known) {
    const score = stringSimilarity(candidate, entry.name);
    if (score < threshold) continue;
    if (!best || score > best.score) {
      best = { merchant: entry.name, score, source: 'fuzzy' };
    }
  }

  return best;
}
