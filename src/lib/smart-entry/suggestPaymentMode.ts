import type { PaymentMode } from '@/types';
import type { PaymentModeHint } from './types';

/** Map parser hints to common payment mode display names. */
const HINT_ALIASES: Record<PaymentModeHint, string[]> = {
  UPI: ['upi', 'gpay', 'google pay', 'phonepe', 'paytm'],
  'credit card': ['credit card', 'credit', 'cc', 'amex'],
  'debit card': ['debit card', 'debit', 'dc'],
  'net banking': ['net banking', 'netbanking', 'bank transfer', 'neft', 'imps', 'rtgs'],
};

export function suggestPaymentMode(
  hint: PaymentModeHint | null | undefined,
  paymentModes: PaymentMode[]
): string | null {
  if (!hint || paymentModes.length === 0) return null;

  const aliases = HINT_ALIASES[hint].map(a => a.toLowerCase());

  // Prefer exact / starts-with on the canonical hint name
  const exact = paymentModes.find(pm => pm.name.toLowerCase() === hint.toLowerCase());
  if (exact) return exact.id;

  for (const pm of paymentModes) {
    const name = pm.name.toLowerCase();
    if (aliases.some(a => name === a || name.includes(a) || a.includes(name))) {
      return pm.id;
    }
  }

  return null;
}
