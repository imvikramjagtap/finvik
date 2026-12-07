import { describe, expect, it } from 'vitest';
import { cosineSimilarity, l2Normalize, meanVector } from './similarity';

describe('cosineSimilarity', () => {
  it('returns 1 for identical normalized vectors', () => {
    const a = l2Normalize([1, 2, 3]);
    expect(cosineSimilarity(a, a)).toBeCloseTo(1, 5);
  });

  it('returns 0 for orthogonal vectors', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
  });

  it('returns negative for opposite directions', () => {
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1, 5);
  });

  it('handles empty vectors', () => {
    expect(cosineSimilarity([], [])).toBe(0);
  });
});

describe('meanVector / l2Normalize', () => {
  it('averages component-wise', () => {
    expect(meanVector([
      [1, 2],
      [3, 4],
    ])).toEqual([2, 3]);
  });

  it('normalizes to unit length', () => {
    const n = l2Normalize([3, 4]);
    expect(Math.hypot(n[0]!, n[1]!)).toBeCloseTo(1, 5);
  });
});
