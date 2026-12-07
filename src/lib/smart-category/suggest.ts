import type { Category, Expense } from '@/types';
import { getOnDeviceAiEnabled } from '@/lib/ai/preference';
import { getAiUnsupportedReason } from '@/lib/ai/support';
import type { OnDeviceAiClient } from '@/lib/ai/client';
import {
  suggestCategory,
  type CategorySuggestion,
} from '@/lib/smart-entry/suggestCategory';
import {
  getCachedExpenseVector,
  getCachedSeedVector,
  pruneExpenseEmbeddings,
  setCachedExpenseVectors,
  setCachedSeedVectors,
} from './embeddingCache';
import { seedTextsForCategory } from './seeds';
import { l2Normalize, meanVector } from './similarity';
import type { SmartCategorySuggestion } from './types';
import {
  matchCategoryPrototype,
  voteCategoryByNeighbors,
  DEFAULT_MIN_CONFIDENCE,
  DEFAULT_SEED_MIN_CONFIDENCE,
  DEFAULT_SIMILARITY_THRESHOLD,
} from './vote';

const BATCH_SIZE = 8;
const HISTORY_CONFIDENCE = 0.62;
/** AI must beat this to override a weak history match. */
const AI_OVERRIDE_HISTORY_MIN = 0.55;

export type EmbedFn = (texts: string[]) => Promise<number[][]>;

export interface SuggestSmartCategoryOptions {
  embed?: EmbedFn;
  /** When false, skip AI entirely (same as toggle off). */
  aiReady?: boolean;
  keywordMap?: Record<string, string[]>;
  similarityThreshold?: number;
  minConfidence?: number;
  seedMinConfidence?: number;
  signal?: AbortSignal;
}

function ruleToSmart(rule: CategorySuggestion): SmartCategorySuggestion {
  if (rule.source === 'keyword' && rule.categoryId) {
    return { categoryId: rule.categoryId, source: 'keyword', confidence: 1, fromAi: false };
  }
  if (rule.source === 'history' && rule.categoryId) {
    return {
      categoryId: rule.categoryId,
      source: 'history',
      confidence: HISTORY_CONFIDENCE,
      fromAi: false,
    };
  }
  return { categoryId: null, source: 'none', confidence: 0, fromAi: false };
}

function expenseText(exp: Expense): string {
  const parts = [exp.merchant?.trim(), exp.description.trim()].filter(Boolean);
  return parts.join(' · ') || exp.description;
}

function queryText(text: string | null | undefined): string {
  return (text ?? '').trim();
}

async function yieldToUi(): Promise<void> {
  await new Promise<void>(resolve => {
    if (typeof setTimeout === 'function') setTimeout(() => resolve(), 0);
    else resolve();
  });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error('Aborted');
    err.name = 'AbortError';
    throw err;
  }
}

async function embedBatched(
  texts: string[],
  embed: EmbedFn,
  signal?: AbortSignal
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    throwIfAborted(signal);
    const chunk = texts.slice(i, i + BATCH_SIZE);
    const vectors = await embed(chunk);
    out.push(...vectors.map(v => l2Normalize(v)));
    if (i + BATCH_SIZE < texts.length) await yieldToUi();
  }
  return out;
}

async function ensureExpenseEmbeddings(
  expenses: Expense[],
  embed: EmbedFn,
  signal?: AbortSignal
): Promise<Map<string, number[]>> {
  const validIds = new Set(expenses.map(e => e.id));
  pruneExpenseEmbeddings(validIds);

  const result = new Map<string, number[]>();
  const missing: Expense[] = [];

  for (const exp of expenses) {
    const cached = getCachedExpenseVector(exp.id);
    if (cached) result.set(exp.id, cached);
    else missing.push(exp);
  }

  if (missing.length === 0) return result;

  const texts = missing.map(expenseText);
  const vectors = await embedBatched(texts, embed, signal);
  const toStore: Record<string, number[]> = {};
  for (let i = 0; i < missing.length; i++) {
    const exp = missing[i]!;
    const vector = vectors[i];
    if (!vector) continue;
    result.set(exp.id, vector);
    toStore[exp.id] = vector;
  }
  setCachedExpenseVectors(toStore);
  return result;
}

async function ensureSeedEmbeddings(
  categories: Category[],
  embed: EmbedFn,
  signal?: AbortSignal
): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();
  const missing: Category[] = [];

  for (const cat of categories) {
    const cached = getCachedSeedVector(cat.id);
    if (cached) result.set(cat.id, cached);
    else missing.push(cat);
  }

  if (missing.length === 0) return result;

  const toStore: Record<string, number[]> = {};
  for (const cat of missing) {
    throwIfAborted(signal);
    const phrases = seedTextsForCategory(cat.name);
    const vectors = await embedBatched(phrases, embed, signal);
    const prototype = l2Normalize(meanVector(vectors));
    result.set(cat.id, prototype);
    toStore[cat.id] = prototype;
    await yieldToUi();
  }
  setCachedSeedVectors(toStore);
  return result;
}

async function suggestFromEmbeddings(
  text: string,
  categories: Category[],
  expenses: Expense[],
  embed: EmbedFn,
  options: SuggestSmartCategoryOptions
): Promise<SmartCategorySuggestion | null> {
  const [queryVec] = await embedBatched([text], embed, options.signal);
  if (!queryVec) return null;

  const expenseVectors = await ensureExpenseEmbeddings(expenses, embed, options.signal);
  const neighbors = expenses
    .map(exp => {
      const vector = expenseVectors.get(exp.id);
      if (!vector) return null;
      return { categoryId: exp.categoryId, vector };
    })
    .filter((n): n is { categoryId: string; vector: number[] } => n !== null)
    .filter(n => categories.some(c => c.id === n.categoryId));

  const voted = voteCategoryByNeighbors(queryVec, neighbors, {
    similarityThreshold: options.similarityThreshold ?? DEFAULT_SIMILARITY_THRESHOLD,
    minConfidence: options.minConfidence ?? DEFAULT_MIN_CONFIDENCE,
  });

  if (voted) {
    return {
      categoryId: voted.categoryId,
      source: 'ai',
      confidence: voted.confidence,
      fromAi: true,
    };
  }

  const seeds = await ensureSeedEmbeddings(categories, embed, options.signal);
  const prototypes = categories
    .map(cat => {
      const vector = seeds.get(cat.id);
      if (!vector) return null;
      return { categoryId: cat.id, vector };
    })
    .filter((p): p is { categoryId: string; vector: number[] } => p !== null);

  const seedHit = matchCategoryPrototype(queryVec, prototypes, {
    minConfidence: options.seedMinConfidence ?? DEFAULT_SEED_MIN_CONFIDENCE,
  });

  if (seedHit) {
    return {
      categoryId: seedHit.categoryId,
      source: 'ai',
      confidence: seedHit.confidence,
      fromAi: true,
    };
  }

  return null;
}

function isAiUsable(options: SuggestSmartCategoryOptions): boolean {
  if (options.aiReady === false) return false;
  // Injected embed (tests / custom callers) opts into the AI path once not explicitly disabled.
  if (options.embed) return true;
  if (getAiUnsupportedReason()) return false;
  if (!getOnDeviceAiEnabled()) return false;
  return options.aiReady === true;
}

/**
 * Precedence:
 * 1. Keyword rules always win (confident merchant map).
 * 2. If AI is off / not ready / unsupported → identical to suggestCategory today.
 * 3. History is a weak rule — keep it unless AI is clearly more confident.
 * 4. When rules miss, use AI neighbor voting, then seed prototypes, else none.
 */
export async function suggestSmartCategory(
  text: string | null | undefined,
  categories: Category[],
  expenses: Expense[] = [],
  options: SuggestSmartCategoryOptions = {}
): Promise<SmartCategorySuggestion> {
  const trimmed = queryText(text);
  const rule = suggestCategory(trimmed, categories, expenses, options.keywordMap);
  const fromRules = ruleToSmart(rule);

  if (fromRules.source === 'keyword') return fromRules;
  if (!trimmed || categories.length === 0) return fromRules;
  if (!isAiUsable(options)) return fromRules;

  let embed = options.embed;
  if (!embed) {
    try {
      const { getOnDeviceAiClient } = await import('@/lib/ai/client');
      const client: OnDeviceAiClient = getOnDeviceAiClient();
      if (client.getStatus().state !== 'ready') return fromRules;
      embed = (texts: string[]) => client.embed(texts);
    } catch {
      return fromRules;
    }
  }

  try {
    const ai = await suggestFromEmbeddings(trimmed, categories, expenses, embed, options);
    if (!ai?.categoryId) return fromRules;

    if (fromRules.source === 'history' && fromRules.categoryId) {
      if (ai.confidence >= AI_OVERRIDE_HISTORY_MIN && ai.confidence > fromRules.confidence) {
        return ai;
      }
      return fromRules;
    }

    return ai;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    return fromRules;
  }
}

export { AI_OVERRIDE_HISTORY_MIN, HISTORY_CONFIDENCE };
