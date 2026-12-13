import type { Expense } from '@/types';
import type { ImportSummary, PreviewRow } from './types';

export type ExpenseDraft = Omit<Expense, 'id' | 'createdAt'>;

function descriptionFor(row: PreviewRow): string {
  const merchant = row.transaction.merchant?.trim();
  if (merchant) return merchant;
  const note = row.transaction.note?.trim();
  if (note) return note;
  return 'Imported expense';
}

/** Convert confirmed preview rows into expense drafts ready for the store. */
export function previewRowsToExpenseDrafts(rows: PreviewRow[]): ExpenseDraft[] {
  const drafts: ExpenseDraft[] = [];

  for (const row of rows) {
    if (!row.include) continue;
    if (row.transaction.type !== 'expense') continue;
    if (!row.categoryId || !row.paymentModeId) continue;

    drafts.push({
      date: row.transaction.date,
      description: descriptionFor(row),
      amount: row.transaction.amount,
      categoryId: row.categoryId,
      paymentModeId: row.paymentModeId,
      notes: row.transaction.note,
      merchant: row.transaction.merchant,
      source: 'import',
      importId: row.transaction.id,
    });
  }

  return drafts;
}

export function summarizeImport(rows: PreviewRow[], addedCount: number): ImportSummary {
  let skippedDuplicateId = 0;
  let skippedLikelyDuplicate = 0;
  let skippedIncome = 0;
  let skippedInvalid = 0;
  let skippedByUser = 0;

  for (const row of rows) {
    if (row.disposition === 'skip_duplicate_id') {
      skippedDuplicateId += 1;
      continue;
    }
    if (row.disposition === 'skip_income') {
      skippedIncome += 1;
      continue;
    }
    if (row.disposition === 'skip_invalid') {
      skippedInvalid += 1;
      continue;
    }
    if (row.disposition === 'skip_likely_duplicate' && !row.include) {
      skippedLikelyDuplicate += 1;
      continue;
    }
    if (row.disposition === 'add' && !row.include) {
      skippedByUser += 1;
      continue;
    }
    if (row.disposition === 'skip_likely_duplicate' && row.include) {
      // counted in added
      continue;
    }
  }

  return {
    added: addedCount,
    skippedDuplicateId,
    skippedLikelyDuplicate,
    skippedIncome,
    skippedInvalid,
    skippedByUser,
  };
}
