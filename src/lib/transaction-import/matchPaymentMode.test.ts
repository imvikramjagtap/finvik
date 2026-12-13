import { describe, expect, it } from 'vitest';
import { DEFAULT_PAYMENT_MODES } from '@/lib/storage';
import { matchPaymentModeByName, resolveDefaultPaymentMode } from './matchPaymentMode';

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

  it('returns none when unmatched', () => {
    const result = matchPaymentModeByName('Crypto Wallet', DEFAULT_PAYMENT_MODES);
    expect(result.source).toBe('none');
    expect(result.paymentModeId).toBeNull();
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
