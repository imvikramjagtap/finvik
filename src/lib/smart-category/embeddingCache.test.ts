import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import assetManifest from '@/lib/ai/asset-manifest.json';
import {
  EMBEDDING_CACHE_FORMAT,
  EMBEDDING_CACHE_KEY,
  MAX_CACHED_EXPENSES,
  __embeddingCodec,
  clearEmbeddingCache,
  decodeExpenseVector,
  decodeMerchantVector,
  getCachedExpenseVector,
  readEmbeddingCache,
  seedCacheKey,
  setCachedExpenseVectors,
  setCachedSeedVectors,
  setCachedMerchantVectors,
  getCachedSeedVector,
} from './embeddingCache';
import { clearOnDeviceAiCaches } from '@/lib/ai/cache';

describe('embeddingCache', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('round-trips float vectors through the codec', () => {
    const original = [0.1, -0.25, 0.5, 1];
    const encoded = __embeddingCodec.float32ToBase64(original);
    const decoded = __embeddingCodec.base64ToFloat32(encoded);
    expect(decoded).toHaveLength(original.length);
    original.forEach((v, i) => expect(decoded[i]).toBeCloseTo(v, 5));
  });

  it('stores and reads expense embeddings with a single payload parse', () => {
    setCachedExpenseVectors({ exp1: [0.2, 0.3, 0.4] });
    const cache = readEmbeddingCache();
    expect(cache.format).toBe(EMBEDDING_CACHE_FORMAT);
    const got = decodeExpenseVector(cache, 'exp1');
    expect(got).toHaveLength(3);
    expect(got![0]).toBeCloseTo(0.2, 5);
    expect(MAX_CACHED_EXPENSES).toBe(400);
  });

  it('keys seed vectors by category id and name', () => {
    setCachedSeedVectors({ [seedCacheKey('cat_8', 'Shopping')]: [1, 0, 0] });
    expect(getCachedSeedVector('cat_8', 'Shopping')).toHaveLength(3);
    expect(getCachedSeedVector('cat_8', 'Retail')).toBeNull();
  });

  it('invalidates when model revision or format changes', () => {
    setCachedExpenseVectors({ exp1: [1, 0, 0] });
    const payload = readEmbeddingCache();
    localStorage.setItem(
      EMBEDDING_CACHE_KEY,
      JSON.stringify({
        format: EMBEDDING_CACHE_FORMAT,
        revision: 'not-the-current-revision',
        expenses: payload.expenses,
        seeds: {},
        merchants: {},
      })
    );

    const next = readEmbeddingCache();
    expect(next.revision).toBe(assetManifest.revision);
    expect(next.expenses).toEqual({});
    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeNull();
  });

  it('stores merchant embeddings in the same cache payload', () => {
    setCachedMerchantVectors({ zomato: [0.5, 0.5, 0] });
    const cache = readEmbeddingCache();
    expect(cache.format).toBe(EMBEDDING_CACHE_FORMAT);
    expect(decodeMerchantVector(cache, 'zomato')).toHaveLength(3);
  });

  it('invalidates format-2 payloads missing merchants', () => {
    localStorage.setItem(
      EMBEDDING_CACHE_KEY,
      JSON.stringify({
        format: 2,
        revision: assetManifest.revision,
        expenses: { exp1: __embeddingCodec.float32ToBase64([1, 0, 0]) },
        seeds: {},
      })
    );
    const next = readEmbeddingCache();
    expect(next.format).toBe(EMBEDDING_CACHE_FORMAT);
    expect(next.expenses).toEqual({});
    expect(next.merchants).toEqual({});
    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeNull();
  });

  it('clearEmbeddingCache and clearOnDeviceAiCaches remove the key', async () => {
    setCachedExpenseVectors({ exp1: [1, 2, 3] });
    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeTruthy();
    clearEmbeddingCache();
    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeNull();

    setCachedExpenseVectors({ exp1: [1, 2, 3] });
    expect(getCachedExpenseVector('exp1')).toBeTruthy();
    vi.stubGlobal('caches', {
      keys: async () => [],
      delete: async () => true,
    });
    await clearOnDeviceAiCaches();
    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeNull();
  });
});
