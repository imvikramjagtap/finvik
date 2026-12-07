import { normalizeMerchantKey } from './normalize';

/**
 * Heuristic: rules merchant is missing or looks unreliable
 * (OCR digit confusions, tiny tokens, heavy punctuation noise).
 */
export function isLowConfidenceMerchant(merchant: string | null | undefined): boolean {
  if (merchant == null) return true;
  const trimmed = merchant.trim();
  if (trimmed.length < 2) return true;

  // Digits embedded in letter runs (Zomat0, Sw1ggy) — OCR / SMS garble.
  if (/[A-Za-z][0-9]|[0-9][A-Za-z]/.test(trimmed) && !/@/.test(trimmed)) {
    return true;
  }

  const key = normalizeMerchantKey(trimmed);
  if (key.length < 2) return true;

  // Mostly punctuation / symbols after strip
  const letters = (trimmed.match(/[A-Za-z]/g) || []).length;
  if (letters < 2) return true;

  return false;
}
