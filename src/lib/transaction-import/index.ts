export { FINVIK_IMPORT_VERSION } from './types';
export type {
  FinvikImportFileV1,
  ImportTransactionV1,
  ImportTransactionType,
  ParseImportResult,
  PreviewRow,
  PreviewDisposition,
  CategoryMatchSource,
  PaymentMatchSource,
  RowIssue,
  ImportSummary,
} from './types';

export { parseFinvikImport, validateImportTransaction } from './parse';
export {
  CATEGORY_ALIASES,
  CATEGORY_ALIAS_ENTRIES,
  matchCategoryByName,
  resolveFallbackCategory,
} from './matchCategory';
export type { CategoryMatchResult } from './matchCategory';
export {
  PAYMENT_ALIASES,
  PAYMENT_ALIAS_ENTRIES,
  labelContainsAliasToken,
  matchPaymentModeByName,
  resolveDefaultPaymentMode,
} from './matchPaymentMode';
export type { PaymentMatchResult } from './matchPaymentMode';
export { collectImportedIds, hasImportedId, findLikelyDuplicate } from './dedupe';
export { buildImportPreview } from './buildPreview';
export type { BuildPreviewOptions } from './buildPreview';
export { previewRowsToExpenseDrafts, summarizeImport, rowsMissingCategory } from './applyImport';
export type { ExpenseDraft } from './applyImport';
