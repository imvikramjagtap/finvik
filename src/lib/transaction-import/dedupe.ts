import type { Expense } from '@/types';
import type { ImportTransactionV1 } from './types';

function normalizeMerchant(value: string | undefined | null): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Collect import ids already stored on expenses. */
export function collectImportedIds(expenses: Expense[]): Set<string> {
  const ids = new Set<string>();
  for (const expense of expenses) {
    if (expense.importId) ids.add(expense.importId);
  }
  return ids;
}

export function hasImportedId(expenses: Expense[], importId: string): boolean {
  return expenses.some(e => e.importId === importId);
}

/**
 * Find an existing expense that looks like the same purchase:
 * same calendar date, same amount, and same merchant (case-insensitive).
 * Description is used when the import merchant is empty.
 */
export function findLikelyDuplicate(
  transaction: ImportTransactionV1,
  expenses: Expense[]
): Expense | undefined {
  const merchant = normalizeMerchant(transaction.merchant);
  return expenses.find(expense => {
    if (expense.date !== transaction.date) return false;
    if (expense.amount !== transaction.amount) return false;
    const existing = normalizeMerchant(expense.merchant) || normalizeMerchant(expense.description);
    if (!merchant && !existing) return true;
    if (!merchant || !existing) return false;
    return existing === merchant;
  });
}
