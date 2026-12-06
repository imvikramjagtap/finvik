/** Indian amount parsing: Rs / Rs. / INR / ₹, commas, lakh grouping, decimals. */

/** Match a currency-tagged amount, capturing the numeric part. */
const CURRENCY_AMOUNT =
  /(?:(?:rs\.?|inr|₹)\s*)([\d,]+(?:\.\d{1,2})?)/gi;

const DEBIT_VERB =
  /\b(?:debited|spent|paid|sent|purchase(?:d)?|txn|transaction|trs?f|withdrawn|withdrawal|using\s+(?:\w+\s+){0,4}card)\b/gi;

/**
 * Labels whose following amount is a balance/limit, not the txn.
 * Matched only immediately before a candidate amount.
 */
const BALANCE_LABEL_BEFORE =
  /(?:(?:avl|avail(?:able)?)\s*(?:bal(?:ance)?\.?|limit)|(?:a\/c|acct|account)\s*(?:bal(?:ance)?\.?)|(?:credit\s*)?limit|balance\s*(?:is)?|bal\.?\s*(?:is)?)\s*:?\s*$/i;

/** Account / card last-4 prefixes immediately before a 4-digit token. */
const LAST4_BEFORE =
  /(?:(?:xx|x{2,}|\*{2,}|x+)\s*|(?:a\/c|acct|account|card)\s*(?:no\.?\s*)?[*x]*|(?:ending|ends?\s+with)\s+)$/i;

export function parseIndianAmount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

function isAfterBalanceLabel(text: string, amountIndex: number): boolean {
  const before = text.slice(Math.max(0, amountIndex - 40), amountIndex);
  return BALANCE_LABEL_BEFORE.test(before);
}

function isAccountLast4(text: string, amountIndex: number, numericRaw: string): boolean {
  const digits = numericRaw.replace(/,/g, '');
  if (!/^\d{4}$/.test(digits)) return false;
  const before = text.slice(Math.max(0, amountIndex - 24), amountIndex);
  return LAST4_BEFORE.test(before);
}

function debitVerbDistance(text: string, amountIndex: number): number | null {
  let best: number | null = null;
  for (const match of text.matchAll(DEBIT_VERB)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    // "Rs.500 debited" — amount just before the verb
    if (amountIndex < start && start - amountIndex <= 28) {
      const dist = start - amountIndex;
      if (best == null || dist < best) best = dist;
      continue;
    }
    // "debited for Rs.500" / "spent Rs.500" — amount soon after the verb
    if (amountIndex >= start && amountIndex - end <= 64) {
      const dist = amountIndex - start;
      if (best == null || dist < best) best = dist;
    }
  }
  return best;
}

interface AmountCandidate {
  amount: number;
  index: number;
  verbDist: number | null;
}

function collectCurrencyCandidates(text: string): AmountCandidate[] {
  const out: AmountCandidate[] = [];
  for (const match of text.matchAll(CURRENCY_AMOUNT)) {
    const amount = parseIndianAmount(match[1]);
    if (amount == null) continue;
    const index = match.index ?? 0;
    if (isAfterBalanceLabel(text, index)) continue;
    if (isAccountLast4(text, index, match[1])) continue;
    out.push({
      amount,
      index,
      verbDist: debitVerbDistance(text, index),
    });
  }
  return out;
}

function pickBest(candidates: AmountCandidate[]): number | null {
  if (candidates.length === 0) return null;
  const nearVerb = candidates
    .filter(c => c.verbDist != null)
    .sort((a, b) => (a.verbDist as number) - (b.verbDist as number));
  if (nearVerb.length > 0) return nearVerb[0].amount;
  // No verb nearby — first non-balance currency amount (left-to-right)
  return candidates[0].amount;
}

/**
 * Prefer the currency amount tied to a debit verb.
 * Skip only amounts immediately after Avl/Available Bal/Balance/limit labels.
 * Never treat account/card last-4 tokens as amounts.
 */
export function extractTransactionAmount(text: string): number | null {
  const tagged = pickBest(collectCurrencyCandidates(text));
  if (tagged != null) return tagged;

  // Fallback: bare number near a debit verb (no currency prefix)
  for (const match of text.matchAll(DEBIT_VERB)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const window = text.slice(end, end + 64);
    const bare = /([\d,]+(?:\.\d{1,2})?)/.exec(window);
    if (!bare) continue;
    const absIndex = end + (bare.index ?? 0);
    if (isAfterBalanceLabel(text, absIndex)) continue;
    if (isAccountLast4(text, absIndex, bare[1])) continue;
    const amount = parseIndianAmount(bare[1]);
    if (amount != null) return amount;
  }

  // Amount immediately before a debit verb without a currency tag: "500 debited"
  for (const match of text.matchAll(DEBIT_VERB)) {
    const start = match.index ?? 0;
    const before = text.slice(Math.max(0, start - 28), start);
    const bare = /([\d,]+(?:\.\d{1,2})?)\s*$/.exec(before);
    if (!bare) continue;
    const absIndex = Math.max(0, start - 28) + (bare.index ?? 0);
    if (isAfterBalanceLabel(text, absIndex)) continue;
    if (isAccountLast4(text, absIndex, bare[1])) continue;
    const amount = parseIndianAmount(bare[1]);
    if (amount != null) return amount;
  }

  return null;
}
