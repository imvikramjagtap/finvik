import { toLocalDateString } from '@/lib/date';
import { parseIndianAmount } from './amount';
import { extractTransactionDate } from './dates';
import type { PaymentModeHint } from './types';

export interface ParsedReceipt {
  amount: number | null;
  merchant: string | null;
  /** Local calendar date YYYY-MM-DD (falls back to today). */
  date: string;
  paymentMode: PaymentModeHint | null;
  raw: string;
  confidence: number;
  message?: string;
}

interface AmountHit {
  amount: number;
  lineIndex: number;
  score: number;
  label: string;
}

const PREFERRED_LABELS: { pattern: RegExp; score: number; label: string }[] = [
  { pattern: /\bgrand\s*total\b/i, score: 100, label: 'grand total' },
  { pattern: /\bamount\s*payable\b/i, score: 95, label: 'amount payable' },
  { pattern: /\bnet\s*amount\b/i, score: 90, label: 'net amount' },
  { pattern: /\btotal\s*amount\b/i, score: 85, label: 'total amount' },
  { pattern: /\btotal\s*due\b/i, score: 82, label: 'total due' },
  { pattern: /\bbill\s*total\b/i, score: 80, label: 'bill total' },
  { pattern: /\btotal\b/i, score: 70, label: 'total' },
];

const AVOID_LABEL =
  /\b(?:sub\s*-?\s*total|subtotal|total\s*(?:items?|qty|quantity|count)|taxable|tax\b|c?gst|s?gst|i?gst|vat\b|cess\b|change\b|tender(?:ed)?|cash\s*tender|round\s*off|discount|savings?|you\s*saved|balance\s*due|tip\b|service\s*charge|delivery\s*(?:fee|charge)|packing)\b/i;

const AMOUNT_TOKEN =
  /(?:(?:rs\.?|inr|₹)\s*)?([\d,]+(?:\.\d{1,2})?)/gi;

const NOISE_LINE =
  /^(?:tel|phone|ph|mob|gstin|gst|cin|fssai|invoice|inv|bill\s*no|order\s*no|token|www\.|http|thank|visit|customer\s*care)/i;

/** Fix common OCR confusions in total labels (0/O, 1/l). */
function normalizeOcrLabelTypos(line: string): string {
  return line
    .replace(/\bt0tal\b/gi, 'Total')
    .replace(/\btota1\b/gi, 'Total')
    .replace(/\bgrand\s*t0tal\b/gi, 'Grand Total');
}

function normalizeLines(text: string): string[] {
  return text
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => normalizeOcrLabelTypos(l.replace(/\s+/g, ' ').trim()))
    .filter(Boolean);
}

function amountsInLine(line: string): number[] {
  const out: number[] = [];
  for (const match of line.matchAll(AMOUNT_TOKEN)) {
    const n = parseIndianAmount(match[1]);
    if (n != null && n >= 1) out.push(n);
  }
  return out;
}

function preferredLabel(line: string): { score: number; label: string } | null {
  if (AVOID_LABEL.test(line)) return null;
  for (const pref of PREFERRED_LABELS) {
    if (pref.pattern.test(line)) {
      if (
        pref.label === 'total' &&
        /\b(?:sub\s*-?\s*total|total\s*(?:items?|qty|quantity|count))\b/i.test(line)
      ) {
        return null;
      }
      return { score: pref.score, label: pref.label };
    }
  }
  return null;
}

function collectLabeledTotals(lines: string[]): AmountHit[] {
  const hits: AmountHit[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const pref = preferredLabel(line);
    if (!pref) continue;

    const sameLine = amountsInLine(line);
    if (sameLine.length > 0) {
      hits.push({
        amount: sameLine[sameLine.length - 1],
        lineIndex: i,
        score: pref.score,
        label: pref.label,
      });
      continue;
    }

    // Amount often sits on the next line after the label
    if (i + 1 < lines.length && !preferredLabel(lines[i + 1]) && !AVOID_LABEL.test(lines[i + 1])) {
      const next = amountsInLine(lines[i + 1]);
      if (next.length > 0) {
        hits.push({
          amount: next[next.length - 1],
          lineIndex: i,
          score: pref.score - 2,
          label: pref.label,
        });
      }
    }
  }

  return hits;
}

export function extractReceiptAmount(text: string): number | null {
  const lines = normalizeLines(text);
  const hits = collectLabeledTotals(lines);
  if (hits.length === 0) return null;

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.lineIndex - a.lineIndex;
  });

  return hits[0].amount;
}

export function extractReceiptMerchant(text: string): string | null {
  const lines = normalizeLines(text);
  const candidates: string[] = [];

  for (const line of lines.slice(0, 8)) {
    if (NOISE_LINE.test(line)) continue;
    if (AVOID_LABEL.test(line)) continue;
    if (preferredLabel(line)) continue;
    if (/^\d+([./-]\d+){1,2}$/.test(line)) continue;
    if (/^[\d\s+\-()]+$/.test(line)) continue;
    if (line.length < 3) continue;
    if (amountsInLine(line).length > 0 && line.length < 12) continue;
    // Skip pure address-ish lines that are mostly numbers/punctuation
    const letters = (line.match(/[A-Za-z]/g) || []).length;
    if (letters < 3) continue;
    candidates.push(line.replace(/[|*]+/g, ' ').replace(/\s+/g, ' ').trim());
    if (candidates.length >= 2) break;
  }

  if (candidates.length === 0) return null;
  // Prefer the first substantial store-name line; join short brand + branch lightly
  if (candidates.length >= 2 && candidates[0].length <= 18 && candidates[1].length <= 24) {
    const combo = `${candidates[0]} ${candidates[1]}`.trim();
    if (combo.length <= 40) return combo;
  }
  return candidates[0];
}

export function extractReceiptDate(text: string, now: Date): string {
  const fromHelper = extractTransactionDate(text, now);
  if (fromHelper) return fromHelper;

  // YYYY-MM-DD / YYYY/MM/DD (common on e-commerce invoices)
  const iso = /\b(20\d{2})[/.-](\d{1,2})[/.-](\d{1,2})\b/.exec(text);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]) - 1;
    const d = Number(iso[3]);
    const dt = new Date(y, m, d);
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) {
      return toLocalDateString(dt);
    }
  }

  return toLocalDateString(now);
}

export function extractReceiptPaymentMode(text: string): PaymentModeHint | null {
  const lower = text.toLowerCase();
  if (/\b(?:upi|gpay|google\s*pay|phonepe|paytm)\b/.test(lower)) return 'UPI';
  if (/\b(?:credit\s*card|visa|mastercard|amex|rupay)\b/.test(lower)) return 'credit card';
  if (/\b(?:debit\s*card)\b/.test(lower)) return 'debit card';
  if (/\b(?:card|pos)\b/.test(lower) && !/\bcash\b/.test(lower)) return 'credit card';
  if (/\b(?:net\s*banking|neft|imps)\b/.test(lower)) return 'net banking';
  return null;
}

/**
 * Parse synthetic or OCR receipt text into an expense draft.
 * Does not keep the image; `raw` is the OCR text for optional local notes only.
 */
export function parseReceiptOcr(text: string, now: Date = new Date()): ParsedReceipt {
  const cleaned = text.trim();
  if (!cleaned) {
    return {
      amount: null,
      merchant: null,
      date: toLocalDateString(now),
      paymentMode: null,
      raw: '',
      confidence: 0,
      message: 'No text found on the receipt. Try a clearer photo.',
    };
  }

  const amount = extractReceiptAmount(cleaned);
  const merchant = extractReceiptMerchant(cleaned);
  const date = extractReceiptDate(cleaned, now);
  const paymentMode = extractReceiptPaymentMode(cleaned);

  if (amount == null) {
    return {
      amount: null,
      merchant,
      date,
      paymentMode,
      raw: cleaned,
      confidence: 0.2,
      message:
        'Could not find a total on this receipt. Enter the amount manually, or try a sharper photo.',
    };
  }

  let confidence = 0.55;
  if (merchant) confidence += 0.15;
  if (extractTransactionDate(cleaned, now)) confidence += 0.1;
  if (paymentMode) confidence += 0.05;

  return {
    amount,
    merchant,
    date,
    paymentMode,
    raw: cleaned,
    confidence: Math.min(0.9, confidence),
  };
}
