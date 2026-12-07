import type { Category, Expense } from '@/types';
import { toLocalDateString } from '@/lib/date';

export type MonthTotal = {
  month: string;
  label: string;
  total: number;
};

export type CategoryTotal = {
  categoryId: string;
  categoryName: string;
  total: number;
};

export type MerchantTotal = {
  merchant: string;
  total: number;
  count: number;
};

export type ExpenseSummary = {
  generatedAt: string;
  currency: 'INR';
  monthsCovered: string[];
  perMonth: MonthTotal[];
  thisMonth: MonthTotal | null;
  lastMonth: MonthTotal | null;
  monthDelta: number | null;
  perCategoryRecent: CategoryTotal[];
  topMerchants: MerchantTotal[];
  expenseCount: number;
  text: string;
};

function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

function monthLabel(month: string): string {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
  });
}

function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split('-').map(Number);
  const d = new Date(year, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Quote user-sourced strings so they stay data inside FACTS. */
function fenceData(value: string): string {
  return JSON.stringify(value);
}

/**
 * Compact local facts for Ask finvik. All numbers in answers must come from this.
 */
export function buildExpenseSummary(
  expenses: Expense[],
  categories: Category[],
  opts?: { months?: number; topMerchants?: number; now?: Date }
): ExpenseSummary {
  const monthCount = opts?.months ?? 6;
  const topN = opts?.topMerchants ?? 5;
  const now = opts?.now ?? new Date();
  const currentMonth = monthKey(toLocalDateString(now));

  const monthsCovered: string[] = [];
  for (let i = monthCount - 1; i >= 0; i -= 1) {
    monthsCovered.push(shiftMonth(currentMonth, -i));
  }
  const monthSet = new Set(monthsCovered);

  const catMap = new Map(categories.map(c => [c.id, c.name]));
  const perMonthMap = new Map<string, number>();
  const perCategoryMap = new Map<string, number>();
  const merchantMap = new Map<string, { total: number; count: number }>();

  let expenseCount = 0;
  for (const expense of expenses) {
    const month = monthKey(expense.date);
    if (!monthSet.has(month)) continue;
    expenseCount += 1;
    perMonthMap.set(month, (perMonthMap.get(month) ?? 0) + expense.amount);

    const catName = catMap.get(expense.categoryId) ?? 'Unknown';
    perCategoryMap.set(catName, (perCategoryMap.get(catName) ?? 0) + expense.amount);

    const merchant = (expense.merchant || expense.description || '').trim();
    if (merchant) {
      const prev = merchantMap.get(merchant) ?? { total: 0, count: 0 };
      prev.total += expense.amount;
      prev.count += 1;
      merchantMap.set(merchant, prev);
    }
  }

  const perMonth: MonthTotal[] = monthsCovered.map(month => ({
    month,
    label: monthLabel(month),
    total: roundMoney(perMonthMap.get(month) ?? 0),
  }));

  const thisMonth = perMonth.find(m => m.month === currentMonth) ?? null;
  const lastMonthKey = shiftMonth(currentMonth, -1);
  const lastMonth = perMonth.find(m => m.month === lastMonthKey) ?? null;
  const monthDelta =
    thisMonth && lastMonth ? roundMoney(thisMonth.total - lastMonth.total) : null;

  const perCategoryRecent: CategoryTotal[] = [...perCategoryMap.entries()]
    .map(([categoryName, total]) => ({
      categoryId: categoryName,
      categoryName,
      total: roundMoney(total),
    }))
    .sort((a, b) => b.total - a.total);

  const topMerchants: MerchantTotal[] = [...merchantMap.entries()]
    .map(([merchant, info]) => ({
      merchant,
      total: roundMoney(info.total),
      count: info.count,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, topN);

  const lines: string[] = [
    `Currency: INR (₹)`,
    `Months covered: ${monthsCovered.map(monthLabel).join(', ')}`,
    `Expense rows in window: ${expenseCount}`,
    'Per-month totals:',
    ...perMonth.map(m => `- ${m.label}: ₹${m.total}`),
  ];

  if (thisMonth && lastMonth) {
    lines.push(
      `This month (${thisMonth.label}): ₹${thisMonth.total}`,
      `Last month (${lastMonth.label}): ₹${lastMonth.total}`,
      `This month vs last month: ₹${monthDelta}`
    );
  }

  lines.push('Per-category totals (same window):');
  if (perCategoryRecent.length === 0) {
    lines.push('- (none)');
  } else {
    for (const cat of perCategoryRecent) {
      lines.push(`- ${fenceData(cat.categoryName)}: ₹${cat.total}`);
    }
  }

  lines.push(`Top ${topN} merchants (same window):`);
  if (topMerchants.length === 0) {
    lines.push('- (none)');
  } else {
    for (const m of topMerchants) {
      lines.push(`- ${fenceData(m.merchant)}: ₹${m.total} (${m.count} times)`);
    }
  }

  return {
    generatedAt: now.toISOString(),
    currency: 'INR',
    monthsCovered,
    perMonth,
    thisMonth,
    lastMonth,
    monthDelta,
    perCategoryRecent,
    topMerchants,
    expenseCount,
    text: lines.join('\n'),
  };
}

/** Collect numeric amounts present in the summary for grounding checks. */
export function collectSummaryNumbers(summary: ExpenseSummary): Set<string> {
  const nums = new Set<string>();
  const add = (n: number) => {
    nums.add(String(n));
    nums.add(n.toFixed(2));
    nums.add(String(Math.round(n)));
  };
  add(summary.expenseCount);
  for (const m of summary.perMonth) add(m.total);
  for (const c of summary.perCategoryRecent) add(c.total);
  for (const m of summary.topMerchants) {
    add(m.total);
    add(m.count);
  }
  if (summary.monthDelta != null) add(summary.monthDelta);
  return nums;
}
