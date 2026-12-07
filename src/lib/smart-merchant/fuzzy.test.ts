import { describe, expect, it } from 'vitest';
import { fuzzyMatchMerchant, stringSimilarity } from './fuzzy';
import type { KnownMerchant } from './types';

const known: KnownMerchant[] = [
  { name: 'Zomato', key: 'zomato' },
  { name: 'Swiggy', key: 'swiggy' },
  { name: 'D Mart', key: 'd mart' },
];

describe('fuzzy merchant match', () => {
  it('matches OCR-style digit confusions (Zomat0 → Zomato, Sw1ggy → Swiggy)', () => {
    expect(stringSimilarity('Zomat0', 'Zomato')).toBeGreaterThanOrEqual(0.86);
    expect(stringSimilarity('Sw1ggy', 'Swiggy')).toBeGreaterThanOrEqual(0.86);
    const hit = fuzzyMatchMerchant('Zomat0', known);
    expect(hit?.merchant).toBe('Zomato');
    expect(hit?.source).toBe('fuzzy');
    expect(fuzzyMatchMerchant('Sw1ggy', known)?.merchant).toBe('Swiggy');
  });

  it('matches case and spacing variants', () => {
    expect(fuzzyMatchMerchant('d-mart', known)?.merchant).toBe('D Mart');
    expect(fuzzyMatchMerchant('SWIGGY', known)?.merchant).toBe('Swiggy');
  });

  it('returns null below the threshold', () => {
    expect(fuzzyMatchMerchant('completely unrelated cafe', known)).toBeNull();
    expect(fuzzyMatchMerchant('Zm', known, 0.95)).toBeNull();
  });
});
