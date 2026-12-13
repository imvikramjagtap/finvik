import type { PaymentMode } from '@/types';
import type { PaymentMatchSource } from './types';

/** Free-text payment labels → known payment mode name fragments. */
export const PAYMENT_ALIASES: Record<string, string[]> = {
  upi: ['UPI'],
  gpay: ['UPI'],
  'google pay': ['UPI'],
  phonepe: ['UPI'],
  paytm: ['UPI'],
  bhim: ['UPI'],
  cash: ['Cash'],
  'credit card': ['Credit Card'],
  credit: ['Credit Card'],
  cc: ['Credit Card'],
  amex: ['Credit Card'],
  'debit card': ['Debit Card'],
  debit: ['Debit Card'],
  dc: ['Debit Card'],
  'bank transfer': ['Bank Transfer'],
  'net banking': ['Bank Transfer'],
  netbanking: ['Bank Transfer'],
  neft: ['Bank Transfer'],
  imps: ['Bank Transfer'],
  rtgs: ['Bank Transfer'],
  transfer: ['Bank Transfer'],
};

export interface PaymentMatchResult {
  paymentModeId: string | null;
  label: string;
  source: PaymentMatchSource;
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findByName(modes: PaymentMode[], name: string): PaymentMode | undefined {
  const needle = normalize(name);
  return modes.find(m => normalize(m.name) === needle);
}

function findPartial(modes: PaymentMode[], name: string): PaymentMode | undefined {
  const needle = normalize(name);
  return modes.find(m => {
    const mn = normalize(m.name);
    return mn.includes(needle) || needle.includes(mn);
  });
}

/**
 * Match a free-text payment method to an existing finvik payment mode.
 * Does not create modes. Returns source 'none' when unmatched (caller may apply default).
 */
export function matchPaymentModeByName(
  label: string | undefined | null,
  paymentModes: PaymentMode[]
): PaymentMatchResult {
  if (!label?.trim() || paymentModes.length === 0) {
    return { paymentModeId: null, label: label?.trim() || '(none)', source: 'none' };
  }

  const trimmed = label.trim();
  const exact = findByName(paymentModes, trimmed);
  if (exact) {
    return { paymentModeId: exact.id, label: exact.name, source: 'exact' };
  }

  const aliases = PAYMENT_ALIASES[normalize(trimmed)];
  if (aliases) {
    for (const hint of aliases) {
      const hit = findByName(paymentModes, hint) || findPartial(paymentModes, hint);
      if (hit) {
        return { paymentModeId: hit.id, label: hit.name, source: 'alias' };
      }
    }
  }

  // Also try alias keys as substrings of the label (e.g. "Paid via PhonePe")
  for (const [alias, hints] of Object.entries(PAYMENT_ALIASES)) {
    if (normalize(trimmed).includes(alias)) {
      for (const hint of hints) {
        const hit = findByName(paymentModes, hint) || findPartial(paymentModes, hint);
        if (hit) {
          return { paymentModeId: hit.id, label: hit.name, source: 'alias' };
        }
      }
    }
  }

  const partial = findPartial(paymentModes, trimmed);
  if (partial) {
    return { paymentModeId: partial.id, label: partial.name, source: 'partial' };
  }

  return { paymentModeId: null, label: trimmed, source: 'none' };
}

/** Prefer UPI when present, otherwise the first configured payment mode. */
export function resolveDefaultPaymentMode(paymentModes: PaymentMode[]): PaymentMatchResult {
  if (paymentModes.length === 0) {
    return { paymentModeId: null, label: '(none)', source: 'none' };
  }
  const upi = findByName(paymentModes, 'UPI');
  const mode = upi ?? paymentModes[0];
  return { paymentModeId: mode.id, label: mode.name, source: 'default' };
}
