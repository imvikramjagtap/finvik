import {
  FINVIK_IMPORT_VERSION,
  type FinvikImportFileV1,
  type ImportTransactionV1,
  type ParseImportResult,
  type RowIssue,
} from './types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidCalendarDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false;
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function issue(
  index: number,
  message: string,
  severity: RowIssue['severity'] = 'error',
  field?: string
): RowIssue {
  return { index, message, severity, field };
}

/** Validate one raw transaction object. Returns the normalized row or issues. */
export function validateImportTransaction(
  raw: unknown,
  index: number
): { transaction?: ImportTransactionV1; issues: RowIssue[] } {
  const issues: RowIssue[] = [];

  if (!isPlainObject(raw)) {
    return { issues: [issue(index, `Row ${index + 1}: expected an object, got ${Array.isArray(raw) ? 'array' : typeof raw}`)] };
  }

  const id = raw.id;
  if (typeof id !== 'string' || !id.trim()) {
    issues.push(issue(index, `Row ${index + 1}: "id" must be a non-empty string`, 'error', 'id'));
  }

  const type = raw.type;
  if (type !== 'expense' && type !== 'income') {
    issues.push(issue(index, `Row ${index + 1}: "type" must be "expense" or "income"`, 'error', 'type'));
  }

  const date = raw.date;
  if (typeof date !== 'string' || !isValidCalendarDate(date)) {
    issues.push(issue(index, `Row ${index + 1}: "date" must be a real calendar day in YYYY-MM-DD form`, 'error', 'date'));
  }

  const amount = raw.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    issues.push(issue(index, `Row ${index + 1}: "amount" must be a positive number`, 'error', 'amount'));
  }

  if (raw.currency !== undefined && (typeof raw.currency !== 'string' || !raw.currency.trim())) {
    issues.push(issue(index, `Row ${index + 1}: "currency" must be a non-empty string when provided`, 'error', 'currency'));
  }

  for (const optional of ['merchant', 'category', 'paymentMethod', 'note'] as const) {
    if (raw[optional] !== undefined && typeof raw[optional] !== 'string') {
      issues.push(issue(index, `Row ${index + 1}: "${optional}" must be a string when provided`, 'error', optional));
    }
  }

  const hardErrors = issues.filter(i => i.severity === 'error');
  if (hardErrors.length > 0) {
    return { issues };
  }

  const currency =
    typeof raw.currency === 'string' && raw.currency.trim()
      ? raw.currency.trim().toUpperCase()
      : 'INR';

  if (currency !== 'INR') {
    issues.push(
      issue(
        index,
        `Row ${index + 1}: currency "${currency}" is not INR — amount will be treated as rupees`,
        'warning',
        'currency'
      )
    );
  }

  const transaction: ImportTransactionV1 = {
    id: (id as string).trim(),
    type: type as ImportTransactionV1['type'],
    date: date as string,
    amount: amount as number,
    currency,
  };

  if (typeof raw.merchant === 'string' && raw.merchant.trim()) transaction.merchant = raw.merchant.trim();
  if (typeof raw.category === 'string' && raw.category.trim()) transaction.category = raw.category.trim();
  if (typeof raw.paymentMethod === 'string' && raw.paymentMethod.trim()) {
    transaction.paymentMethod = raw.paymentMethod.trim();
  }
  if (typeof raw.note === 'string' && raw.note.trim()) transaction.note = raw.note.trim();

  return { transaction, issues };
}

/**
 * Parse a finvikImport v1 JSON string.
 * File-level failures set ok=false; per-row failures are collected so valid rows can still import.
 */
export function parseFinvikImport(jsonText: string): ParseImportResult {
  const fileErrors: string[] = [];
  const rowIssues: RowIssue[] = [];
  const validTransactions: ParseImportResult['validTransactions'] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      fileErrors: ['This is not valid JSON. Check for missing commas, quotes, or brackets.'],
      rowIssues: [],
      validTransactions: [],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      fileErrors: ['Import file must be a JSON object with a "finvikImport" version and "transactions" array.'],
      rowIssues: [],
      validTransactions: [],
    };
  }

  if (parsed.finvikImport !== FINVIK_IMPORT_VERSION) {
    fileErrors.push(
      `Unsupported import version (got ${String(parsed.finvikImport)}, expected ${FINVIK_IMPORT_VERSION}).`
    );
  }

  if (!Array.isArray(parsed.transactions)) {
    fileErrors.push('"transactions" must be an array.');
  }

  if (fileErrors.length > 0) {
    return { ok: false, fileErrors, rowIssues, validTransactions };
  }

  const transactions = parsed.transactions as unknown[];
  if (transactions.length === 0) {
    return {
      ok: false,
      fileErrors: ['The file has no transactions to import.'],
      rowIssues,
      validTransactions,
    };
  }

  const seenIds = new Set<string>();
  for (let i = 0; i < transactions.length; i++) {
    const { transaction, issues } = validateImportTransaction(transactions[i], i);
    rowIssues.push(...issues);
    if (!transaction) continue;

    if (seenIds.has(transaction.id)) {
      rowIssues.push(
        issue(i, `Row ${i + 1}: duplicate id "${transaction.id}" within this file — only the first is kept`, 'error', 'id')
      );
      continue;
    }
    seenIds.add(transaction.id);
    validTransactions.push({ index: i, transaction });
  }

  const file: FinvikImportFileV1 = {
    finvikImport: FINVIK_IMPORT_VERSION,
    transactions: validTransactions.map(v => v.transaction),
  };
  if (typeof parsed.source === 'string') file.source = parsed.source;
  if (typeof parsed.createdAt === 'string') file.createdAt = parsed.createdAt;

  return {
    ok: validTransactions.length > 0,
    file,
    fileErrors:
      validTransactions.length === 0
        ? ['No valid transactions found. Fix the row errors below and try again.']
        : [],
    rowIssues,
    validTransactions,
  };
}
