import { displayMerchantName } from './normalize';

const STOP_WORDS = new Set([
  'rs',
  'inr',
  'upi',
  'ref',
  'txn',
  'avl',
  'bal',
  'a/c',
  'ac',
  'info',
  'bank',
  'debited',
  'credited',
  'payment',
  'paid',
  'sent',
  'transfer',
  'trf',
  'from',
  'your',
  'card',
  'account',
  'on',
  'via',
  'to',
  'at',
  'for',
  'the',
  'and',
  'with',
  'using',
  'not',
  'call',
  'sms',
  'alert',
  'neft',
  'imps',
  'rtgs',
  'hdfc',
  'sbi',
  'icici',
  'axis',
  'kotak',
  'yes',
  'pnb',
  'boi',
  'atm',
  'pos',
  'emi',
]);

function pushCandidate(out: string[], seen: Set<string>, raw: string | undefined | null) {
  if (!raw) return;
  const cleaned = displayMerchantName(raw);
  if (cleaned.length < 2 || cleaned.length > 60) return;
  const key = cleaned.toLowerCase();
  if (seen.has(key)) return;
  if (/^(avl|available|bal|a\/c|info|alert)/i.test(cleaned)) return;
  if (/^\d+$/.test(cleaned)) return;
  seen.add(key);
  out.push(cleaned);
}

/**
 * Generate candidate merchant spans from an SMS body when rules miss
 * or look unreliable. Order prefers explicit UPI / to / at phrases.
 */
export function extractMerchantCandidateSpans(text: string): string[] {
  const raw = text.trim();
  if (!raw) return [];

  const out: string[] = [];
  const seen = new Set<string>();

  const patterns: RegExp[] = [
    /\b(?:to|paid to|sent to)\s+VPA\s+([^\s,]+@[^\s,]+)/gi,
    /\bVPA\s+([^\s,]+@[^\s,]+)/gi,
    /\bP2M\/([A-Za-z0-9 .&'-]{2,40})/gi,
    /\b(?:paid|sent)\s+to\s+([^\s,]+@[^\s,]+)/gi,
    /\bto\s+([^\s,]+@[^\s,]+)/gi,
    /\b(?:trf|trs?f|transfer(?:red)?)\s+to\s+([A-Za-z0-9 &.'/-]{2,40})/gi,
    /\b(?:paid|sent)\s+to\s+([A-Za-z0-9 &.'@/-]{2,40})/gi,
    /\bat\s+([A-Za-z0-9 &.'/-]{2,40})/gi,
    /\btowards\s+([A-Za-z0-9 &.'/-]{2,40})/gi,
    /\bfor\s+(?!(?:rs\.?|inr|₹|pos|txn|purchase|payment)\b)([A-Za-z][A-Za-z0-9 &.'/-]{2,40})/gi,
  ];

  for (const re of patterns) {
    re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(raw)) !== null) {
      let span = match[1] ?? '';
      span = span.replace(/\s+(?:on|via|ref|upi|avl|info|txn)\b.*$/i, '').trim();
      pushCandidate(out, seen, span);
    }
  }

  // Uppercase token runs (brand-like): SWIGGY, D MART, BIG BASKET
  for (const match of raw.matchAll(/\b([A-Z][A-Z0-9]{1,}(?:\s+[A-Z][A-Z0-9]{1,}){0,3})\b/g)) {
    const token = match[1] ?? '';
    const words = token.split(/\s+/);
    if (words.every(w => STOP_WORDS.has(w.toLowerCase()))) continue;
    if (words.length === 1 && STOP_WORDS.has(token.toLowerCase())) continue;
    pushCandidate(out, seen, token);
  }

  // VPA local-part as a last-resort brand hint: zomato@okhdfcbank → zomato
  for (const match of raw.matchAll(/\b([a-z][a-z0-9._-]{2,30})@[a-z][a-z0-9.-]{1,30}\b/gi)) {
    const local = (match[1] ?? '').replace(/[._-]+/g, ' ').trim();
    if (local && !STOP_WORDS.has(local.toLowerCase())) {
      pushCandidate(out, seen, local);
    }
  }

  return out.slice(0, 12);
}

/**
 * Candidate lines from the top of OCR receipt text (header / store name area).
 */
export function extractReceiptMerchantCandidates(text: string, maxLines = 8): string[] {
  const lines = text
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, maxLines);

  const out: string[] = [];
  const seen = new Set<string>();
  const noise =
    /^(?:tel|phone|ph|mob|gstin|gst|cin|fssai|invoice|inv|bill\s*no|order\s*no|token|www\.|http|thank|visit|customer\s*care|total|grand|amount|sub\s*-?\s*total)/i;

  for (const line of lines) {
    if (noise.test(line)) continue;
    if (/^\d+([./-]\d+){1,2}$/.test(line)) continue;
    if (/^[\d\s+\-()]+$/.test(line)) continue;
    const letters = (line.match(/[A-Za-z]/g) || []).length;
    if (letters < 3) continue;
    pushCandidate(out, seen, line.replace(/[|*]+/g, ' '));
  }

  return out.slice(0, 6);
}
