import type { Category } from '@/types';
import type { CategoryMatchSource } from './types';

/**
 * Free-text labels from external tools → finvik category name hints.
 * Keys and values are matched case-insensitively.
 */
export const CATEGORY_ALIAS_ENTRIES: Array<[string, string[]]> = [
  ['food & dining', ['Dining Out', 'Food']],
  ['food and dining', ['Dining Out', 'Food']],
  ['food', ['Dining Out', 'Food']],
  ['dining', ['Dining Out']],
  ['dining out', ['Dining Out']],
  ['restaurants', ['Dining Out']],
  ['restaurant', ['Dining Out']],
  ['meals', ['Dining Out']],
  ['groceries', ['Groceries']],
  ['grocery', ['Groceries']],
  ['supermarket', ['Groceries']],
  ['transport', ['Transport']],
  ['transportation', ['Transport']],
  ['transit', ['Transport']],
  ['commute', ['Transport']],
  ['cab', ['Transport']],
  ['taxi', ['Transport']],
  ['fuel', ['Transport']],
  ['petrol', ['Transport']],
  ['healthcare', ['Healthcare']],
  ['health', ['Healthcare']],
  ['medical', ['Healthcare']],
  ['medicine', ['Healthcare']],
  ['pharmacy', ['Healthcare']],
  ['insurance', ['Insurance']],
  ['housing', ['Housing & Utilities']],
  ['utilities', ['Housing & Utilities']],
  ['housing & utilities', ['Housing & Utilities']],
  ['bills', ['Housing & Utilities']],
  ['rent', ['Housing & Utilities']],
  ['electricity', ['Housing & Utilities']],
  ['entertainment', ['Entertainment']],
  ['fun', ['Entertainment']],
  ['movies', ['Entertainment']],
  ['shopping', ['Shopping']],
  ['retail', ['Shopping']],
  ['clothes', ['Shopping']],
  ['travel', ['Travel']],
  ['vacation', ['Travel']],
  ['flights', ['Travel']],
  ['hotels', ['Travel']],
  ['subscriptions', ['Subscriptions']],
  ['subscription', ['Subscriptions']],
  ['subs', ['Subscriptions']],
  ['saas', ['Subscriptions']],
  ['investments', ['Investments']],
  ['investing', ['Investments']],
  ['stocks', ['Investments']],
  ['emergency fund', ['Emergency Fund']],
  ['emergency', ['Emergency Fund']],
  ['retirement', ['Retirement']],
  ['pension', ['Retirement']],
  ['other', ['Other', 'Uncategorized']],
  ['uncategorized', ['Other', 'Uncategorized']],
  ['misc', ['Other', 'Uncategorized']],
  ['miscellaneous', ['Other', 'Uncategorized']],
];

export const CATEGORY_ALIASES = new Map<string, string[]>(CATEGORY_ALIAS_ENTRIES);

export interface CategoryMatchResult {
  categoryId: string | null;
  label: string;
  source: CategoryMatchSource;
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findByName(categories: Category[], name: string): Category | undefined {
  const needle = normalize(name);
  return categories.find(c => normalize(c.name) === needle);
}

function findPartial(categories: Category[], name: string): Category | undefined {
  const needle = normalize(name);
  return categories.find(c => {
    const cn = normalize(c.name);
    return cn.includes(needle) || needle.includes(cn);
  });
}

/** Only an explicit Other / Uncategorized category — never invent one or pick Housing. */
function findOtherCategory(categories: Category[]): Category | undefined {
  return findByName(categories, 'Other') || findByName(categories, 'Uncategorized');
}

/**
 * Match a free-text category label to an existing finvik category.
 * Does not create categories. Caller may run smart suggestion when source is 'none'.
 */
export function matchCategoryByName(
  label: string | undefined | null,
  categories: Category[]
): CategoryMatchResult {
  if (!label?.trim() || categories.length === 0) {
    return { categoryId: null, label: label?.trim() || '(none)', source: 'none' };
  }

  const trimmed = label.trim();
  const exact = findByName(categories, trimmed);
  if (exact) {
    return { categoryId: exact.id, label: exact.name, source: 'exact' };
  }

  const aliases = CATEGORY_ALIASES.get(normalize(trimmed));
  if (aliases) {
    for (const hint of aliases) {
      const hit = findByName(categories, hint) || findPartial(categories, hint);
      if (hit) {
        return { categoryId: hit.id, label: hit.name, source: 'alias' };
      }
    }
  }

  const partial = findPartial(categories, trimmed);
  if (partial) {
    return { categoryId: partial.id, label: partial.name, source: 'partial' };
  }

  return { categoryId: null, label: trimmed, source: 'none' };
}

/**
 * Last resort after name match and smart suggestion both miss.
 * Returns Other/Uncategorized only when the user already has that category;
 * otherwise leaves the category unset so the preview requires a pick.
 */
export function resolveFallbackCategory(categories: Category[]): CategoryMatchResult {
  const other = findOtherCategory(categories);
  if (!other) {
    return { categoryId: null, label: '(pick a category)', source: 'none' };
  }
  return { categoryId: other.id, label: other.name, source: 'fallback' };
}
