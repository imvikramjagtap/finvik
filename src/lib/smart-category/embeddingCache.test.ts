import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import assetManifest from '@/lib/ai/asset-manifest.json';
import {
  EMBEDDING_CACHE_KEY,
  __embeddingCodec,
  clearEmbeddingCache,
  getCachedExpenseVector,
  readEmbeddingCache,
  setCachedExpenseVectors,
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

  it('stores and reads expense embeddings', () => {
    setCachedExpenseVectors({ exp1: [0.2, 0.3, 0.4] });
    const got = getCachedExpenseVector('exp1');
    expect(got).toHaveLength(3);
    expect(got![0]).toBeCloseTo(0.2, 5);
  });

  it('invalidates when model revision changes', () => {
    setCachedExpenseVectors({ exp1: [1, 0, 0] });
    const payload = readEmbeddingCache();
    localStorage.setItem(
      EMBEDDING_CACHE_KEY,
      JSON.stringify({
        format: 1,
        revision: 'not-the-current-revision',
        expenses: payload.expenses,
        seeds: {},
      })
    );

    const next = readEmbeddingCache();
    expect(next.revision).toBe(assetManifest.revision);
    expect(next.expenses).toEqual({});
    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeNull();
  });

  it('clearEmbeddingCache and clearOnDeviceAiCaches remove the key', async () => {
    setCachedExpenseVectors({ exp1: [1, 2, 3] });
    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeTruthy();
    clearEmbeddingCache();
    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeNull();

    setCachedExpenseVectors({ exp1: [1, 2, 3] });
    vi.stubGlobal('caches', {
      keys: async () => [],
      delete: async () => true,
    });
    await clearOnDeviceAiCaches();
    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeNull();
  });
});
