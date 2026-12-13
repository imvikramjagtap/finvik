import { describe, expect, it } from 'vitest';
import { DEFAULT_PAYMENT_MODES } from '@/lib/storage';
import {
  labelContainsAliasToken,
  matchPaymentModeByName,
  resolveDefaultPaymentMode,
} from './matchPaymentMode';

describe('matchPaymentModeByName', () => {
  it('matches exact names', () => {
    const result = matchPaymentModeByName('UPI', DEFAULT_PAYMENT_MODES);
    expect(result.source).toBe('exact');
    expect(result.paymentModeId).toBe('pm_1');
  });

  it('maps PhonePe and GPay to UPI', () => {
    expect(matchPaymentModeByName('PhonePe', DEFAULT_PAYMENT_MODES).paymentModeId).toBe('pm_1');
    expect(matchPaymentModeByName('GPay', DEFAULT_PAYMENT_MODES).paymentModeId).toBe('pm_1');
  });

  it('maps credit card aliases', () => {
    const result = matchPaymentModeByName('credit', DEFAULT_PAYMENT_MODES);
    expect(result.paymentModeId).toBe('pm_3');
    expect(result.source).toBe('alias');
  });

  it('matches whole-token aliases inside longer labels', () => {
    expect(matchPaymentModeByName('Paid via PhonePe', DEFAULT_PAYMENT_MODES).paymentModeId).toBe(
      'pm_1'
    );
    expect(matchPaymentModeByName('cc swipe', DEFAULT_PAYMENT_MODES).paymentModeId).toBe('pm_3');
  });

  it('does not match short aliases inside unrelated words', () => {
    const savings = matchPaymentModeByName('Savings Account', DEFAULT_PAYMENT_MODES);
    expect(savings.paymentModeId).toBeNull();
    expect(savings.source).toBe('none');

    const medical = matchPaymentModeByName('Medical card', DEFAULT_PAYMENT_MODES);
    expect(medical.paymentModeId).toBeNull();
  });

  it('returns none when unmatched', () => {
    const result = matchPaymentModeByName('Crypto Wallet', DEFAULT_PAYMENT_MODES);
    expect(result.source).toBe('none');
    expect(result.paymentModeId).toBeNull();
  });

  it('does not crash on Object.prototype property names', () => {
    expect(() => matchPaymentModeByName('constructor', DEFAULT_PAYMENT_MODES)).not.toThrow();
    expect(() => matchPaymentModeByName('__proto__', DEFAULT_PAYMENT_MODES)).not.toThrow();
    expect(matchPaymentModeByName('constructor', DEFAULT_PAYMENT_MODES).source).toBe('none');
  });
});

describe('labelContainsAliasToken', () => {
  it('requires word boundaries', () => {
    expect(labelContainsAliasToken('savings account', 'cc')).toBe(false);
    expect(labelContainsAliasToken('cc swipe', 'cc')).toBe(true);
    expect(labelContainsAliasToken('paid via phonepe', 'phonepe')).toBe(true);
  });
});

describe('resolveDefaultPaymentMode', () => {
  it('defaults to UPI when available', () => {
    const result = resolveDefaultPaymentMode(DEFAULT_PAYMENT_MODES);
    expect(result.paymentModeId).toBe('pm_1');
    expect(result.source).toBe('default');
  });

  it('uses the first mode when UPI is missing', () => {
    const modes = [{ id: 'pm_x', name: 'Cash' }];
    const result = resolveDefaultPaymentMode(modes);
    expect(result.paymentModeId).toBe('pm_x');
  });
});
