/** finvikImport format version 1 — produced by external assistants. */

export const FINVIK_IMPORT_VERSION = 1;

export type ImportTransactionType = 'expense' | 'income';

export interface ImportTransactionV1 {
  id: string;
  type: ImportTransactionType;
  date: string;
  amount: number;
  currency?: string;
  merchant?: string;
  category?: string;
  paymentMethod?: string;
  note?: string;
}

export interface FinvikImportFileV1 {
  finvikImport: typeof FINVIK_IMPORT_VERSION;
  source?: string;
  createdAt?: string;
  transactions: ImportTransactionV1[];
}

export type RowIssueSeverity = 'error' | 'warning';

export interface RowIssue {
  index: number;
  field?: string;
  message: string;
  severity: RowIssueSeverity;
}

export type CategoryMatchSource =
  | 'exact'
  | 'alias'
  | 'partial'
  | 'smart'
  | 'fallback'
  | 'none';

export type PaymentMatchSource = 'exact' | 'alias' | 'partial' | 'default' | 'none';

export type PreviewDisposition =
  | 'add'
  | 'skip_duplicate_id'
  | 'skip_likely_duplicate'
  | 'skip_income';

export interface PreviewRow {
  /** Stable key for React lists (row index in the source file). */
  index: number;
  transaction: ImportTransactionV1;
  disposition: PreviewDisposition;
  /** User can flip keep/skip for likely duplicates. */
  include: boolean;
  categoryId: string | null;
  categoryMatchLabel: string;
  categoryMatchSource: CategoryMatchSource;
  paymentModeId: string | null;
  paymentMatchLabel: string;
  paymentMatchSource: PaymentMatchSource;
  currencyWarning?: string;
  /** Existing expense id when a likely duplicate was found. */
  likelyDuplicateExpenseId?: string;
  /** Amount on the likely-duplicate expense — format in the UI (Private Mode). */
  likelyDuplicateAmount?: number;
  likelyDuplicateLabel?: string;
  issues: string[];
}

export interface ParseImportResult {
  ok: boolean;
  file?: FinvikImportFileV1;
  fileErrors: string[];
  rowIssues: RowIssue[];
  /** Rows that passed per-row validation (may still include income). */
  validTransactions: Array<{ index: number; transaction: ImportTransactionV1 }>;
}

export interface ImportSummary {
  added: number;
  skippedDuplicateId: number;
  skippedLikelyDuplicate: number;
  skippedIncome: number;
  skippedByUser: number;
}
