import { toLocalDateString } from '@/lib/date';
import { extractTransactionAmount } from './amount';
import { extractTransactionDate } from './dates';
import { extractMerchant, extractAccountLast4 } from './merchant';
import { classifyMessage, detectPaymentMode } from './classify';
import type { ParsedTransaction, SmsParser } from './types';

/**
 * On-device rules parser for Indian bank / UPI / card SMS.
 * Structured behind SmsParser so a small model can be plugged in later.
 */
export class RulesSmsParser implements SmsParser {
  parse(text: string, now: Date = new Date()): ParsedTransaction {
    const raw = text.trim();
    const classification = classifyMessage(raw);

    if (classification.kind !== 'expense') {
      return {
        kind: classification.kind,
        amount: null,
        merchant: null,
        date: null,
        paymentMode: null,
        accountLast4: null,
        raw,
        confidence: classification.confidence,
        message: classification.message,
      };
    }

    const amount = extractTransactionAmount(raw);
    if (amount == null) {
      return {
        kind: 'unknown',
        amount: null,
        merchant: null,
        date: null,
        paymentMode: null,
        accountLast4: null,
        raw,
        confidence: 0.6,
        message: 'Recognised a debit SMS but could not find the amount. Check and enter it manually.',
      };
    }

    const merchant = extractMerchant(raw);
    const date = extractTransactionDate(raw, now) ?? toLocalDateString(now);
    const paymentMode = detectPaymentMode(raw);
    const accountLast4 = extractAccountLast4(raw);

    let confidence = classification.confidence;
    if (merchant) confidence += 0.08;
    if (paymentMode) confidence += 0.05;
    if (accountLast4) confidence += 0.03;
    if (extractTransactionDate(raw, now)) confidence += 0.04;
    confidence = Math.min(0.95, confidence);

    return {
      kind: 'expense',
      amount,
      merchant,
      date,
      paymentMode,
      accountLast4,
      raw,
      confidence,
    };
  }
}

const defaultParser = new RulesSmsParser();

/** Convenience entry point used by the UI and tests. */
export function parseTransactionSms(text: string, now: Date = new Date()): ParsedTransaction {
  return defaultParser.parse(text, now);
}
