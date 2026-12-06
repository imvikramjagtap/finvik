import type { ParseKind, PaymentModeHint } from './types';

const OTP_RE =
  /\b(?:otp|one[\s-]?time\s*(?:password|pin)|verification\s*code|do not share|don't share)\b/i;

const PROMO_RE =
  /\b(?:offer|discount|cashback\s+offer|pre[\s-]?approved|limited\s+period|apply\s+now|click\s+here|https?:\/\/|congratulations!?|won\s+a\s+prize|exciting\s+offer)\b/i;

const BALANCE_ONLY_RE =
  /\b(?:avl|avail(?:able)?)\s*(?:bal(?:ance)?|bal\.?)|your\s+(?:a\/c|account)\s+balance\s+is\b/i;

const FAILED_TXN_RE =
  /\b(?:declined|failed|unsuccessful|reversed|txn\s+(?:declined|failed|reversed)|transaction\s+(?:declined|failed|reversed|unsuccessful)|payment\s+(?:declined|failed|unsuccessful))\b/i;

/**
 * Future / upcoming notices only.
 * Completed spends ("has been auto-debited", "successfully auto-debited") must stay expenses.
 */
const SCHEDULED_DEBIT_RE =
  /\b(?:will\s+be\s+auto[\s-]?debited|will\s+be\s+debited|is\s+scheduled(?:\s+to\s+be\s+debited)?|to\s+be\s+(?:auto[\s-]?)?debited|emi\s+(?:is\s+)?due|emi\s+reminder|mandate[\s\S]{0,48}?\bdue\b|standing\s+instruction|upcoming\s+(?:emi|debit|auto[\s-]?debit)|auto[\s-]?debit\s+(?:scheduled|reminder))\b/i;

const CREDIT_RE =
  /\b(?:credited|credit(?:ed)?\s+to|refund(?:ed)?|received|deposited|money\s+received|has\s+been\s+credited|neft\s+cr|imps\s+cr|upi\/cr)\b/i;

const EXPENSE_RE =
  /\b(?:debited|debit(?:ed)?|spent|paid|sent|purchase(?:d)?|txn|transaction|trf\s+to|trs?f\s+to|withdrawn|withdrawal|pos\s*txn|upi[\s/-]?dr|using\s+(?:\w+\s+){0,4}card)\b/i;

export type MessageClass =
  | { kind: ParseKind; message?: string; confidence: number };

export function classifyMessage(text: string): MessageClass {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length < 8) {
    return {
      kind: 'unknown',
      message: 'Could not recognise that message. Paste a bank, UPI, or card debit SMS.',
      confidence: 0.9,
    };
  }

  if (OTP_RE.test(trimmed)) {
    return {
      kind: 'unknown',
      message: 'That looks like an OTP message. finvik only tracks expenses from debit SMS.',
      confidence: 0.95,
    };
  }

  if (FAILED_TXN_RE.test(trimmed)) {
    return {
      kind: 'unknown',
      message: 'That looks like a declined, failed, or reversed transaction — nothing to save.',
      confidence: 0.93,
    };
  }

  if (SCHEDULED_DEBIT_RE.test(trimmed)) {
    return {
      kind: 'unknown',
      message: 'That looks like an EMI, mandate, or upcoming auto-debit reminder, not a completed spend.',
      confidence: 0.92,
    };
  }

  if (PROMO_RE.test(trimmed) && !EXPENSE_RE.test(trimmed)) {
    return {
      kind: 'unknown',
      message: 'That looks like a promo or marketing message, not a transaction.',
      confidence: 0.9,
    };
  }

  // Balance enquiry without a debit verb
  if (BALANCE_ONLY_RE.test(trimmed) && !EXPENSE_RE.test(trimmed) && !CREDIT_RE.test(trimmed)) {
    return {
      kind: 'unknown',
      message: 'That looks like a balance update, not a spend. Paste a debit or UPI payment SMS.',
      confidence: 0.9,
    };
  }

  if (CREDIT_RE.test(trimmed) && !EXPENSE_RE.test(trimmed)) {
    return {
      kind: 'credit',
      message: 'Looks like money received; finvik only tracks expenses.',
      confidence: 0.92,
    };
  }

  // Mixed: refund of a purchase may mention both — prefer credit if refund/credited dominates
  if (/\brefund(?:ed)?\b/i.test(trimmed) || (CREDIT_RE.test(trimmed) && !/\bdebited\b/i.test(trimmed))) {
    if (CREDIT_RE.test(trimmed)) {
      return {
        kind: 'credit',
        message: 'Looks like money received; finvik only tracks expenses.',
        confidence: 0.88,
      };
    }
  }

  if (EXPENSE_RE.test(trimmed)) {
    return { kind: 'expense', confidence: 0.75 };
  }

  return {
    kind: 'unknown',
    message: 'Could not recognise that as an expense SMS. Try a debit, UPI payment, or card purchase alert.',
    confidence: 0.7,
  };
}

export function detectPaymentMode(text: string): PaymentModeHint | null {
  if (
    /\b(?:upi|vpa|gpay|google\s*pay|phonepe|paytm)\b/i.test(text) ||
    /@[a-z0-9.]+/i.test(text)
  ) {
    return 'UPI';
  }
  if (/\b(?:credit\s*card|cc\s*(?:xx|ending)|amex|sbi\s*card|onecard)\b/i.test(text)) {
    return 'credit card';
  }
  if (/\b(?:debit\s*card|dc\s*(?:xx|ending)|pos\s*txn)\b/i.test(text)) {
    return 'debit card';
  }
  if (/\b(?:net\s*banking|netbanking|neft|imps|rtgs|internet\s*banking)\b/i.test(text)) {
    return 'net banking';
  }
  // Card without debit/credit qualifier — often "Card XX1234"
  if (/\bcard\s+(?:xx|x{2,}|\*{2,})?\d{4}\b/i.test(text) && !/\bupi\b/i.test(text)) {
    // Prefer credit card for Amex / SBI Card style; else debit as safer for bank alerts
    if (/\b(?:amex|sbi\s*card|icici\s*bank\s*card)\b/i.test(text)) return 'credit card';
    return 'debit card';
  }
  return null;
}
