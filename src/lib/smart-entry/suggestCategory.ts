import type { Category, Expense } from '@/types';

/**
 * Editable keyword → category name hints.
 * Keys are lowercase substrings matched against the merchant string.
 * Values are preferred category name fragments (case-insensitive contains).
 */
export const DEFAULT_MERCHANT_KEYWORDS: Record<string, string[]> = {
  // Food / dining
  swiggy: ['Dining Out', 'Food', 'Groceries'],
  zomato: ['Dining Out', 'Food', 'Groceries'],
  'dominos': ['Dining Out', 'Food'],
  "domino's": ['Dining Out', 'Food'],
  starbucks: ['Dining Out', 'Food'],
  mcdonald: ['Dining Out', 'Food'],
  cafe: ['Dining Out', 'Food'],
  restaurant: ['Dining Out', 'Food'],
  // Transport
  uber: ['Transport', 'Travel'],
  ola: ['Transport', 'Travel'],
  rapido: ['Transport', 'Travel'],
  irctc: ['Travel', 'Transport'],
  indigo: ['Travel', 'Transport'],
  'air india': ['Travel', 'Transport'],
  petrol: ['Transport'],
  fuel: ['Transport'],
  // Shopping
  amazon: ['Shopping'],
  flipkart: ['Shopping'],
  myntra: ['Shopping'],
  ajio: ['Shopping'],
  meesho: ['Shopping'],
  // Groceries
  bigbasket: ['Groceries'],
  blinkit: ['Groceries'],
  zepto: ['Groceries'],
  dmart: ['Groceries'],
  // Subscriptions / entertainment
  netflix: ['Subscriptions', 'Entertainment'],
  spotify: ['Subscriptions', 'Entertainment'],
  hotstar: ['Subscriptions', 'Entertainment'],
  youtube: ['Subscriptions', 'Entertainment'],
  // Healthcare
  pharmeasy: ['Healthcare'],
  '1mg': ['Healthcare'],
  apollo: ['Healthcare'],
  // Housing
  electricity: ['Housing', 'Utilities'],
  bescom: ['Housing', 'Utilities'],
  'act fibernet': ['Housing', 'Utilities', 'Subscriptions'],
  jio: ['Subscriptions', 'Housing'],
  airtel: ['Subscriptions', 'Housing'],
};

export interface CategorySuggestion {
  categoryId: string | null;
  source: 'keyword' | 'history' | 'none';
}

function findCategoryByHints(categories: Category[], hints: string[]): Category | undefined {
  for (const hint of hints) {
    const lower = hint.toLowerCase();
    const exact = categories.find(c => c.name.toLowerCase() === lower);
    if (exact) return exact;
    const partial = categories.find(c => c.name.toLowerCase().includes(lower) || lower.includes(c.name.toLowerCase()));
    if (partial) return partial;
  }
  return undefined;
}

function mostUsedCategoryForMerchant(
  merchant: string,
  expenses: Expense[],
  categories: Category[]
): string | null {
  const needle = merchant.toLowerCase();
  const counts = new Map<string, number>();
  for (const exp of expenses) {
    const desc = exp.description.toLowerCase();
    const merch = (exp.merchant ?? '').toLowerCase();
    const matched =
      merch.includes(needle) ||
      (merch.length > 2 && needle.includes(merch)) ||
      desc.includes(needle) ||
      (desc.length > 2 && needle.includes(desc));
    if (!matched) continue;
    counts.set(exp.categoryId, (counts.get(exp.categoryId) ?? 0) + 1);
  }
  let bestId: string | null = null;
  let bestCount = 0;
  for (const [id, count] of counts) {
    if (count > bestCount && categories.some(c => c.id === id)) {
      bestId = id;
      bestCount = count;
    }
  }
  return bestId;
}

/**
 * Suggest a category for a merchant using keyword map, then past expenses.
 * @param keywordMap optional override / extension of DEFAULT_MERCHANT_KEYWORDS
 */
export function suggestCategory(
  merchant: string | null | undefined,
  categories: Category[],
  expenses: Expense[] = [],
  keywordMap: Record<string, string[]> = DEFAULT_MERCHANT_KEYWORDS
): CategorySuggestion {
  if (!merchant || categories.length === 0) {
    return { categoryId: null, source: 'none' };
  }

  const lower = merchant.toLowerCase();
  for (const [keyword, hints] of Object.entries(keywordMap)) {
    if (lower.includes(keyword.toLowerCase())) {
      const match = findCategoryByHints(categories, hints);
      if (match) return { categoryId: match.id, source: 'keyword' };
    }
  }

  const fromHistory = mostUsedCategoryForMerchant(merchant, expenses, categories);
  if (fromHistory) return { categoryId: fromHistory, source: 'history' };

  return { categoryId: null, source: 'none' };
}
