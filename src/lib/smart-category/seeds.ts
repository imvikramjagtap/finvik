/**
 * Short seed phrases per category name fragment.
 * Matched against category names with case-insensitive contains / equality.
 */
export const CATEGORY_SEED_PHRASES: Record<string, string[]> = {
  'Housing & Utilities': [
    'rent',
    'electricity bill',
    'water bill',
    'internet broadband',
    'gas cylinder',
  ],
  Housing: ['rent', 'electricity bill', 'home maintenance'],
  Utilities: ['electricity', 'water bill', 'gas bill'],
  Groceries: ['supermarket', 'vegetables', 'kirana store', 'grocery shopping'],
  Transport: ['uber ride', 'ola cab', 'petrol fuel', 'metro ticket', 'auto rickshaw'],
  Healthcare: ['pharmacy medicines', 'doctor clinic', 'hospital bill', 'lab test'],
  Insurance: ['health insurance premium', 'life insurance', 'vehicle insurance'],
  'Dining Out': ['restaurant dinner', 'cafe coffee', 'food delivery', 'swiggy zomato'],
  Entertainment: ['movie tickets', 'concert', 'streaming show', 'games'],
  Shopping: ['online shopping', 'clothes mall', 'electronics store', 'amazon flipkart'],
  Travel: ['flight tickets', 'hotel stay', 'train booking', 'vacation trip'],
  Subscriptions: ['netflix subscription', 'spotify premium', 'saas plan', 'mobile recharge'],
  Investments: ['mutual fund sip', 'stock broker', 'demat investment'],
  'Emergency Fund': ['emergency savings transfer'],
  Retirement: ['provident fund', 'pension contribution', 'retirement savings'],
};

export function seedTextsForCategory(categoryName: string): string[] {
  const exact = CATEGORY_SEED_PHRASES[categoryName];
  if (exact) return [categoryName, ...exact];

  const lower = categoryName.toLowerCase();
  for (const [key, phrases] of Object.entries(CATEGORY_SEED_PHRASES)) {
    if (lower.includes(key.toLowerCase()) || key.toLowerCase().includes(lower)) {
      return [categoryName, ...phrases];
    }
  }
  return [categoryName];
}
