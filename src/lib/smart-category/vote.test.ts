import { describe, expect, it } from 'vitest';
import { matchCategoryPrototype, voteCategoryByNeighbors } from './vote';
import { l2Normalize } from './similarity';

const dining = l2Normalize([1, 0.1, 0]);
const transport = l2Normalize([0, 1, 0.1]);
const shopping = l2Normalize([0.1, 0, 1]);

describe('voteCategoryByNeighbors', () => {
  it('votes for the nearest category above threshold', () => {
    const query = l2Normalize([0.95, 0.12, 0.02]);
    const result = voteCategoryByNeighbors(query, [
      { categoryId: 'cat_dining', vector: dining },
      { categoryId: 'cat_dining', vector: dining },
      { categoryId: 'cat_transport', vector: transport },
      { categoryId: 'cat_shopping', vector: shopping },
    ]);
    expect(result?.categoryId).toBe('cat_dining');
    expect(result!.confidence).toBeGreaterThan(0.48);
  });

  it('returns null when all neighbors are below similarity threshold', () => {
    const query = l2Normalize([0, 0, 1]);
    const far = l2Normalize([1, 0, 0]);
    const result = voteCategoryByNeighbors(
      query,
      [
        { categoryId: 'a', vector: far },
        { categoryId: 'b', vector: far },
      ],
      { similarityThreshold: 0.9, minConfidence: 0.5 }
    );
    expect(result).toBeNull();
  });

  it('returns null when confidence is too low', () => {
    const query = l2Normalize([1, 1, 0]);
    const a = l2Normalize([1, 0.2, 0]);
    const b = l2Normalize([0.2, 1, 0]);
    const result = voteCategoryByNeighbors(
      query,
      [
        { categoryId: 'a', vector: a },
        { categoryId: 'b', vector: b },
      ],
      { similarityThreshold: 0.3, minConfidence: 0.99 }
    );
    expect(result).toBeNull();
  });
});

describe('matchCategoryPrototype', () => {
  it('picks the closest seed prototype', () => {
    const query = l2Normalize([0.05, 0.98, 0.05]);
    const hit = matchCategoryPrototype(query, [
      { categoryId: 'dining', vector: dining },
      { categoryId: 'transport', vector: transport },
      { categoryId: 'shopping', vector: shopping },
    ]);
    expect(hit?.categoryId).toBe('transport');
  });

  it('returns null below seed threshold', () => {
    const hit = matchCategoryPrototype(
      shopping,
      [{ categoryId: 'dining', vector: dining }],
      { minSimilarity: 0.95, minConfidence: 0.95 }
    );
    expect(hit).toBeNull();
  });
});
