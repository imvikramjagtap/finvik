/** Smart Entry v1 — parse bank/UPI/card SMS into expense drafts (rules only). */

export type ParseKind = 'expense' | 'credit' | 'unknown';

export type PaymentModeHint = 'UPI' | 'credit card' | 'debit card' | 'net banking';

export interface ParsedTransaction {
  kind: ParseKind;
  amount: number | null;
  merchant: string | null;
  /** Local calendar date YYYY-MM-DD */
  date: string | null;
  paymentMode: PaymentModeHint | null;
  accountLast4: string | null;
  raw: string;
  /** 0–1; rules-based scores sit in a mid band so a future model can outrank them */
  confidence: number;
  /** Human-readable reason for credit / unknown rejects */
  message?: string;
}

/**
 * Parser strategy. RulesParser is the default; a small on-device model
 * can implement the same interface later as a fallback.
 */
export interface SmsParser {
  parse(text: string, now: Date): ParsedTransaction;
}
