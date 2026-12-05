/** Indian amount parsing: Rs / Rs. / INR / ₹, commas, lakh grouping, decimals. */

const CURRENCY_PREFIX =
  /(?:(?:rs\.?|inr|₹)\s*)/i;

/** Match a currency-tagged amount, capturing the numeric part. */
const CURRENCY_AMOUNT =
  /(?:(?:rs\.?|inr|₹)\s*)([\d,]+(?:\.\d{1,2})?)/gi;

/** Bare number that looks like money near debit verbs (fallback). */
const BARE_AMOUNT = /([\d,]+(?:\.\d{1,2})?)/;

const BALANCE_CONTEXT =
  /\b(?:avl|avail(?:able)?|a\/c)\s*(?:bal(?:ance)?|bal\.?)|balance\s*(?:is|:)|bal\s*(?:is|:)/i;

export function parseIndianAmount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

/**
 * Prefer currency-tagged amounts that are NOT next to a balance phrase.
 * Falls back to the first plausible amount near a debit verb when needed.
 */
export function extractTransactionAmount(text: string): number | null {
  const candidates: { amount: number; index: number; tagged: boolean }[] = [];

  for (const match of text.matchAll(CURRENCY_AMOUNT)) {
    const amount = parseIndianAmount(match[1]);
    if (amount == null) continue;
    const index = match.index ?? 0;
    const windowStart = Math.max(0, index - 40);
    const windowEnd = Math.min(text.length, index + match[0].length + 40);
    const around = text.slice(windowStart, windowEnd);
    if (BALANCE_CONTEXT.test(around)) continue;
    candidates.push({ amount, index, tagged: true });
  }

  if (candidates.length > 0) {
    // First tagged non-balance amount is almost always the txn amount
    return candidates[0].amount;
  }

  // Fallback: amount after debit-like verbs without currency tag
  const verbNear =
    /\b(?:debited|spent|paid|sent|purchase(?:d)?|txn|transaction|trs?f)\b[\s\S]{0,40}?([\d,]+(?:\.\d{1,2})?)/i.exec(
      text
    );
  if (verbNear) {
    const amount = parseIndianAmount(verbNear[1]);
    if (amount != null) return amount;
  }

  // Last resort: first bare amount that isn't in a balance window
  const bare = BARE_AMOUNT.exec(text.replace(CURRENCY_PREFIX, ' '));
  if (bare) {
    const amount = parseIndianAmount(bare[1]);
    if (amount != null) {
      const index = bare.index ?? 0;
      const around = text.slice(Math.max(0, index - 40), index + bare[0].length + 40);
      if (!BALANCE_CONTEXT.test(around)) return amount;
    }
  }

  return null;
}
