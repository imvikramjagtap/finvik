import type { Expense } from '@/types';
import { MAX_CACHED_EXPENSES } from '@/lib/smart-category/embeddingCache';
import { displayMerchantName, normalizeMerchantKey } from './normalize';
import type { KnownMerchant } from './types';

/** Cap known merchants to the most recent few hundred expense merchants. */
export const MAX_KNOWN_MERCHANTS = 300;

/**
 * Build a deduped list of known merchants from past expenses (newest first).
 * Prefers `expense.merchant`, then falls back to description.
 */
export function buildKnownMerchants(
  expenses: Expense[],
  maxMerchants: number = MAX_KNOWN_MERCHANTS,
  maxExpenses: number = MAX_CACHED_EXPENSES
): KnownMerchant[] {
  const capped = expenses.slice(0, maxExpenses);
  const seen = new Set<string>();
  const out: KnownMerchant[] = [];

  for (const exp of capped) {
    const raw = (exp.merchant?.trim() || exp.description.trim() || '').trim();
    if (!raw) continue;
    const name = displayMerchantName(raw);
    const key = normalizeMerchantKey(name);
    if (!key || key.length < 2) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, key });
    if (out.length >= maxMerchants) break;
  }

  return out;
}
