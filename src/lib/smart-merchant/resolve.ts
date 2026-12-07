import type { Expense } from '@/types';
import { getOnDeviceAiEnabled } from '@/lib/ai/preference';
import { getAiUnsupportedReason } from '@/lib/ai/support';
import type { OnDeviceAiClient } from '@/lib/ai/client';
import {
  decodeMerchantVector,
  encodeVector,
  pruneCacheInPlace,
  readEmbeddingCache,
  writeEmbeddingCache,
} from '@/lib/smart-category/embeddingCache';
import { cosineSimilarity, l2Normalize } from '@/lib/smart-category/similarity';
import { DEFAULT_FUZZY_THRESHOLD, fuzzyMatchMerchant } from './fuzzy';
import { buildKnownMerchants, MAX_KNOWN_MERCHANTS } from './knownMerchants';
import { normalizeMerchantKey } from './normalize';
import type { KnownMerchant, ResolveMerchantResult } from './types';

export type EmbedFn = (texts: string[]) => Promise<number[][]>;

export interface ResolveMerchantOptions {
  embed?: EmbedFn;
  aiReady?: boolean;
  known?: KnownMerchant[];
  fuzzyThreshold?: number;
  /** Minimum cosine similarity to accept an embedding match. */
  embeddingThreshold?: number;
  signal?: AbortSignal;
  maxMerchants?: number;
  /** Precomputed merchant vectors (avoids re-embedding per candidate). */
  merchantVectors?: Map<string, number[]>;
}

export const DEFAULT_EMBEDDING_THRESHOLD = 0.72;
/** Short brand tokens need a stricter embedding cut to avoid weak collisions. */
export const SHORT_BRAND_EMBEDDING_THRESHOLD = 0.82;
export const SHORT_BRAND_MAX_LEN = 5;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error('Aborted');
    err.name = 'AbortError';
    throw err;
  }
}

async function yieldToUi(): Promise<void> {
  await new Promise<void>(resolve => {
    if (typeof setTimeout === 'function') setTimeout(() => resolve(), 0);
    else resolve();
  });
}

function isAiUsable(options: ResolveMerchantOptions): boolean {
  if (options.aiReady === false) return false;
  if (options.embed) return true;
  if (getAiUnsupportedReason()) return false;
  if (!getOnDeviceAiEnabled()) return false;
  return options.aiReady === true;
}

function embeddingThresholdFor(candidate: string, base: number): number {
  const key = normalizeMerchantKey(candidate);
  if (key.length > 0 && key.length <= SHORT_BRAND_MAX_LEN) {
    return Math.max(base, SHORT_BRAND_EMBEDDING_THRESHOLD);
  }
  return base;
}

/**
 * Ensure known-merchant vectors are cached. Re-reads localStorage before write
 * so concurrent category embedding updates are not clobbered. Writes only when
 * new vectors were produced or stale merchant keys were pruned.
 */
export async function ensureMerchantEmbeddings(
  known: KnownMerchant[],
  embed: EmbedFn,
  signal?: AbortSignal
): Promise<Map<string, number[]>> {
  const cache = readEmbeddingCache();
  const validKeys = new Set(known.map(m => m.key));
  const pruned = pruneCacheInPlace(
    cache,
    new Set(Object.keys(cache.expenses)),
    new Set(Object.keys(cache.seeds)),
    validKeys
  );

  const result = new Map<string, number[]>();
  const missing: KnownMerchant[] = [];

  for (const entry of known) {
    const cached = decodeMerchantVector(cache, entry.key);
    if (cached) result.set(entry.key, cached);
    else missing.push(entry);
  }

  const newlyEncoded: Record<string, string> = {};
  const BATCH = 8;
  for (let i = 0; i < missing.length; i += BATCH) {
    throwIfAborted(signal);
    const chunk = missing.slice(i, i + BATCH);
    const vectors = await embed(chunk.map(m => m.name));
    for (let j = 0; j < chunk.length; j++) {
      const entry = chunk[j]!;
      const vector = vectors[j];
      if (!vector) continue;
      const normalized = l2Normalize(vector);
      result.set(entry.key, normalized);
      newlyEncoded[entry.key] = encodeVector(normalized);
    }
    if (i + BATCH < missing.length) await yieldToUi();
  }

  if (pruned || Object.keys(newlyEncoded).length > 0) {
    // Merge into the latest payload so a concurrent category write is kept.
    const latest = readEmbeddingCache();
    pruneCacheInPlace(
      latest,
      new Set(Object.keys(latest.expenses)),
      new Set(Object.keys(latest.seeds)),
      validKeys
    );
    for (const [key, encoded] of Object.entries(newlyEncoded)) {
      latest.merchants[key] = encoded;
    }
    writeEmbeddingCache(latest);
  }

  return result;
}

async function embeddingMatch(
  candidate: string,
  known: KnownMerchant[],
  vectors: Map<string, number[]>,
  embed: EmbedFn,
  threshold: number,
  signal?: AbortSignal
): Promise<ResolveMerchantResult | null> {
  throwIfAborted(signal);
  const [queryRaw] = await embed([candidate]);
  if (!queryRaw) return null;
  const query = l2Normalize(queryRaw);
  const cut = embeddingThresholdFor(candidate, threshold);

  let best: ResolveMerchantResult | null = null;

  for (const entry of known) {
    const vector = vectors.get(entry.key);
    if (!vector) continue;
    const score = cosineSimilarity(query, vector);
    if (score < cut) continue;
    if (!best || score > best.score) {
      best = {
        merchant: entry.name,
        score,
        source: 'embedding',
        fromAi: true,
      };
    }
  }

  return best;
}

const NONE: ResolveMerchantResult = {
  merchant: null,
  score: 0,
  source: 'none',
  fromAi: false,
};

async function resolveEmbedFn(options: ResolveMerchantOptions): Promise<EmbedFn | null> {
  if (options.embed) return options.embed;
  try {
    const { getOnDeviceAiClient } = await import('@/lib/ai/client');
    const client: OnDeviceAiClient = getOnDeviceAiClient();
    if (client.getStatus().state !== 'ready') return null;
    return (texts: string[]) => client.embed(texts);
  } catch {
    return null;
  }
}

/**
 * Resolve a candidate string to a known merchant.
 * Tries cheap fuzzy match first; embeddings only when that is inconclusive.
 */
export async function resolveMerchant(
  candidate: string | null | undefined,
  expenses: Expense[] = [],
  options: ResolveMerchantOptions = {}
): Promise<ResolveMerchantResult> {
  const trimmed = (candidate ?? '').trim();
  if (!trimmed) return NONE;
  if (!isAiUsable(options)) return NONE;

  const known =
    options.known ??
    buildKnownMerchants(expenses, options.maxMerchants ?? MAX_KNOWN_MERCHANTS);
  if (known.length === 0) return NONE;

  const fuzzy = fuzzyMatchMerchant(
    trimmed,
    known,
    options.fuzzyThreshold ?? DEFAULT_FUZZY_THRESHOLD
  );
  if (fuzzy) {
    return {
      merchant: fuzzy.merchant,
      score: fuzzy.score,
      source: 'fuzzy',
      fromAi: true,
    };
  }

  const embed = await resolveEmbedFn(options);
  if (!embed) return NONE;

  try {
    const vectors =
      options.merchantVectors ?? (await ensureMerchantEmbeddings(known, embed, options.signal));
    const hit = await embeddingMatch(
      trimmed,
      known,
      vectors,
      embed,
      options.embeddingThreshold ?? DEFAULT_EMBEDDING_THRESHOLD,
      options.signal
    );
    return hit ?? NONE;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    return NONE;
  }
}

/**
 * Pick the best resolved merchant across several candidate spans.
 * Embeddings for known merchants are prepared once, then reused.
 */
export async function resolveBestMerchant(
  candidates: string[],
  expenses: Expense[] = [],
  options: ResolveMerchantOptions = {}
): Promise<ResolveMerchantResult> {
  if (!isAiUsable(options)) return NONE;

  const known =
    options.known ??
    buildKnownMerchants(expenses, options.maxMerchants ?? MAX_KNOWN_MERCHANTS);
  if (known.length === 0 || candidates.length === 0) return NONE;

  const uniq: string[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const t = c.trim();
    if (!t) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    uniq.push(t);
  }

  // Fuzzy-only first pass — avoids embedding work when a span matches cleanly.
  let best: ResolveMerchantResult = NONE;
  const unresolved: string[] = [];
  for (const candidate of uniq) {
    throwIfAborted(options.signal);
    const fuzzy = fuzzyMatchMerchant(
      candidate,
      known,
      options.fuzzyThreshold ?? DEFAULT_FUZZY_THRESHOLD
    );
    if (fuzzy) {
      if (fuzzy.score > best.score) {
        best = {
          merchant: fuzzy.merchant,
          score: fuzzy.score,
          source: 'fuzzy',
          fromAi: true,
        };
      }
      if (fuzzy.score >= 0.98) {
        return best;
      }
      continue;
    }
    unresolved.push(candidate);
  }

  if (unresolved.length === 0) return best;

  const embed = await resolveEmbedFn(options);
  if (!embed) return best;

  try {
    const vectors = await ensureMerchantEmbeddings(known, embed, options.signal);
    for (const candidate of unresolved) {
      throwIfAborted(options.signal);
      const hit = await resolveMerchant(candidate, expenses, {
        ...options,
        known,
        embed,
        merchantVectors: vectors,
      });
      if (!hit.merchant) continue;
      if (hit.score > best.score) best = hit;
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
  }

  return best;
}
