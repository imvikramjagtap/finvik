import type { Category, Expense, PaymentMode } from '@/types';
import { suggestSmartCategory } from '@/lib/smart-category';
import type { EmbedFn } from '@/lib/smart-category/suggest';
import { collectImportedIds, findLikelyDuplicate } from './dedupe';
import { matchCategoryByName, resolveFallbackCategory } from './matchCategory';
import { matchPaymentModeByName, resolveDefaultPaymentMode } from './matchPaymentMode';
import type { ImportTransactionV1, PreviewRow, RowIssue } from './types';

export interface BuildPreviewOptions {
  expenses: Expense[];
  categories: Category[];
  paymentModes: PaymentMode[];
  rowIssues?: RowIssue[];
  /** When true / ready, on-device smart category may fill unmatched labels. */
  aiReady?: boolean;
  embed?: EmbedFn;
  signal?: AbortSignal;
}

function smartQueryText(tx: ImportTransactionV1): string {
  return [tx.merchant, tx.category, tx.note].filter(Boolean).join(' ').trim();
}

async function resolveCategory(
  tx: ImportTransactionV1,
  categories: Category[],
  expenses: Expense[],
  options: BuildPreviewOptions
): Promise<Pick<PreviewRow, 'categoryId' | 'categoryMatchLabel' | 'categoryMatchSource'>> {
  const byName = matchCategoryByName(tx.category, categories);
  if (byName.categoryId) {
    return {
      categoryId: byName.categoryId,
      categoryMatchLabel: byName.label,
      categoryMatchSource: byName.source,
    };
  }

  const query = smartQueryText(tx);
  if (query) {
    try {
      const smart = await suggestSmartCategory(query, categories, expenses, {
        aiReady: options.aiReady,
        embed: options.embed,
        signal: options.signal,
      });
      if (smart.categoryId) {
        const name = categories.find(c => c.id === smart.categoryId)?.name ?? smart.categoryId;
        return {
          categoryId: smart.categoryId,
          categoryMatchLabel: name,
          categoryMatchSource: 'smart',
        };
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
    }
  }

  const fallback = resolveFallbackCategory(categories);
  return {
    categoryId: fallback.categoryId,
    categoryMatchLabel: fallback.label,
    categoryMatchSource: fallback.source,
  };
}

function resolvePayment(
  tx: ImportTransactionV1,
  paymentModes: PaymentMode[]
): Pick<PreviewRow, 'paymentModeId' | 'paymentMatchLabel' | 'paymentMatchSource'> {
  const matched = matchPaymentModeByName(tx.paymentMethod, paymentModes);
  if (matched.paymentModeId) {
    return {
      paymentModeId: matched.paymentModeId,
      paymentMatchLabel: matched.label,
      paymentMatchSource: matched.source,
    };
  }

  const fallback = resolveDefaultPaymentMode(paymentModes);
  return {
    paymentModeId: fallback.paymentModeId,
    paymentMatchLabel: fallback.label,
    paymentMatchSource: fallback.paymentModeId ? 'default' : 'none',
  };
}

function isNonInr(tx: ImportTransactionV1): boolean {
  return Boolean(tx.currency && tx.currency !== 'INR');
}

/**
 * Build a preview of how each valid import row would merge into existing data.
 * Nothing is written — the UI confirms before calling applyImport.
 */
export async function buildImportPreview(
  validTransactions: Array<{ index: number; transaction: ImportTransactionV1 }>,
  options: BuildPreviewOptions
): Promise<PreviewRow[]> {
  const importedIds = collectImportedIds(options.expenses);
  const issuesByIndex = new Map<number, string[]>();
  for (const issue of options.rowIssues ?? []) {
    const list = issuesByIndex.get(issue.index) ?? [];
    list.push(issue.message);
    issuesByIndex.set(issue.index, list);
  }

  const rows: PreviewRow[] = [];

  for (const { index, transaction } of validTransactions) {
    const issues = issuesByIndex.get(index) ?? [];
    const currencyWarning = isNonInr(transaction)
      ? `Currency ${transaction.currency} will be treated as INR`
      : undefined;

    if (transaction.type === 'income') {
      rows.push({
        index,
        transaction,
        disposition: 'skip_income',
        include: false,
        categoryId: null,
        categoryMatchLabel: '—',
        categoryMatchSource: 'none',
        paymentModeId: null,
        paymentMatchLabel: '—',
        paymentMatchSource: 'none',
        currencyWarning,
        issues: [
          ...issues,
          'Income rows are skipped — finvik tracks expenses; monthly income lives in Settings.',
        ],
      });
      continue;
    }

    if (importedIds.has(transaction.id)) {
      rows.push({
        index,
        transaction,
        disposition: 'skip_duplicate_id',
        include: false,
        categoryId: null,
        categoryMatchLabel: '—',
        categoryMatchSource: 'none',
        paymentModeId: null,
        paymentMatchLabel: '—',
        paymentMatchSource: 'none',
        currencyWarning,
        issues: [...issues, `Already imported (id "${transaction.id}")`],
      });
      continue;
    }

    const category = await resolveCategory(
      transaction,
      options.categories,
      options.expenses,
      options
    );
    const payment = resolvePayment(transaction, options.paymentModes);

    const needsCategoryPick = !category.categoryId;
    if (needsCategoryPick) {
      issues.push('Pick a category before importing this row.');
    }

    const likely = findLikelyDuplicate(transaction, options.expenses);
    if (likely) {
      rows.push({
        index,
        transaction,
        disposition: 'skip_likely_duplicate',
        include: false,
        ...category,
        ...payment,
        currencyWarning,
        likelyDuplicateExpenseId: likely.id,
        likelyDuplicateAmount: likely.amount,
        likelyDuplicateLabel: likely.merchant || likely.description || undefined,
        issues: [...issues, `Looks like an existing entry on ${likely.date}`],
      });
      continue;
    }

    // Non-INR and missing category stay unchecked until the user confirms.
    const include = !isNonInr(transaction) && !needsCategoryPick;

    rows.push({
      index,
      transaction,
      disposition: 'add',
      include,
      ...category,
      ...payment,
      currencyWarning,
      issues,
    });
  }

  return rows;
}
