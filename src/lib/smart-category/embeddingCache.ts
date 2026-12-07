import assetManifest from '@/lib/ai/asset-manifest.json';

/** Versioned localStorage key; payload includes model revision for invalidation. */
export const EMBEDDING_CACHE_KEY = 'myfintech_expense_embeddings';
/** Bumped when merchant embeddings were added alongside expenses/seeds. */
export const EMBEDDING_CACHE_FORMAT = 3;
/** Cap cached / embedded history so localStorage stays usable for real app data. */
export const MAX_CACHED_EXPENSES = 400;

export type EmbeddingCachePayload = {
  format: number;
  revision: string;
  /** expenseId → base64-encoded Float32 little-endian vector */
  expenses: Record<string, string>;
  /** `${categoryId}::${name}` → base64 prototype */
  seeds: Record<string, string>;
  /** normalized merchant key → base64 prototype */
  merchants: Record<string, string>;
};

function currentRevision(): string {
  return assetManifest.revision ?? assetManifest.modelId;
}

function float32ToBase64(vector: number[]): string {
  const buf = new ArrayBuffer(vector.length * 4);
  const view = new Float32Array(buf);
  for (let i = 0; i < vector.length; i++) view[i] = vector[i] ?? 0;
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

function base64ToFloat32(encoded: string): number[] {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new Float32Array(bytes.buffer);
  return Array.from(view);
}

export function seedCacheKey(categoryId: string, name: string): string {
  return `${categoryId}::${name}`;
}

function emptyPayload(): EmbeddingCachePayload {
  return {
    format: EMBEDDING_CACHE_FORMAT,
    revision: currentRevision(),
    expenses: {},
    seeds: {},
    merchants: {},
  };
}

export function readEmbeddingCache(): EmbeddingCachePayload {
  try {
    const raw = localStorage.getItem(EMBEDDING_CACHE_KEY);
    if (!raw) return emptyPayload();
    const parsed = JSON.parse(raw) as EmbeddingCachePayload;
    if (
      !parsed ||
      parsed.format !== EMBEDDING_CACHE_FORMAT ||
      parsed.revision !== currentRevision() ||
      typeof parsed.expenses !== 'object' ||
      typeof parsed.seeds !== 'object' ||
      typeof parsed.merchants !== 'object'
    ) {
      clearEmbeddingCache();
      return emptyPayload();
    }
    return parsed;
  } catch {
    clearEmbeddingCache();
    return emptyPayload();
  }
}

export function writeEmbeddingCache(payload: EmbeddingCachePayload): void {
  try {
    localStorage.setItem(
      EMBEDDING_CACHE_KEY,
      JSON.stringify({
        ...payload,
        format: EMBEDDING_CACHE_FORMAT,
        revision: currentRevision(),
      })
    );
  } catch {
    // Quota / private mode — best-effort; suggestion still works without cache.
  }
}

export function clearEmbeddingCache(): void {
  try {
    localStorage.removeItem(EMBEDDING_CACHE_KEY);
  } catch {
    // ignore
  }
}

export function decodeExpenseVector(
  cache: EmbeddingCachePayload,
  expenseId: string
): number[] | null {
  const encoded = cache.expenses[expenseId];
  if (!encoded) return null;
  try {
    return base64ToFloat32(encoded);
  } catch {
    return null;
  }
}

export function decodeSeedVector(cache: EmbeddingCachePayload, key: string): number[] | null {
  const encoded = cache.seeds[key];
  if (!encoded) return null;
  try {
    return base64ToFloat32(encoded);
  } catch {
    return null;
  }
}

export function decodeMerchantVector(
  cache: EmbeddingCachePayload,
  key: string
): number[] | null {
  const encoded = cache.merchants[key];
  if (!encoded) return null;
  try {
    return base64ToFloat32(encoded);
  } catch {
    return null;
  }
}

/** @deprecated Prefer decodeExpenseVector with a single readEmbeddingCache() call. */
export function getCachedExpenseVector(expenseId: string): number[] | null {
  return decodeExpenseVector(readEmbeddingCache(), expenseId);
}

/** @deprecated Prefer decodeSeedVector with a single readEmbeddingCache() call. */
export function getCachedSeedVector(categoryId: string, name?: string): number[] | null {
  const cache = readEmbeddingCache();
  if (name != null) return decodeSeedVector(cache, seedCacheKey(categoryId, name));
  return decodeSeedVector(cache, categoryId);
}

export function setCachedExpenseVectors(entries: Record<string, number[]>): void {
  if (Object.keys(entries).length === 0) return;
  const cache = readEmbeddingCache();
  for (const [id, vector] of Object.entries(entries)) {
    cache.expenses[id] = float32ToBase64(vector);
  }
  writeEmbeddingCache(cache);
}

export function setCachedSeedVectors(entries: Record<string, number[]>): void {
  if (Object.keys(entries).length === 0) return;
  const cache = readEmbeddingCache();
  for (const [key, vector] of Object.entries(entries)) {
    cache.seeds[key] = float32ToBase64(vector);
  }
  writeEmbeddingCache(cache);
}

export function setCachedMerchantVectors(entries: Record<string, number[]>): void {
  if (Object.keys(entries).length === 0) return;
  const cache = readEmbeddingCache();
  for (const [key, vector] of Object.entries(entries)) {
    cache.merchants[key] = float32ToBase64(vector);
  }
  writeEmbeddingCache(cache);
}

export function pruneExpenseEmbeddings(validIds: Set<string>): void {
  const cache = readEmbeddingCache();
  let changed = false;
  for (const id of Object.keys(cache.expenses)) {
    if (!validIds.has(id)) {
      delete cache.expenses[id];
      changed = true;
    }
  }
  if (changed) writeEmbeddingCache(cache);
}

export function pruneCacheInPlace(
  cache: EmbeddingCachePayload,
  validExpenseIds: Set<string>,
  validSeedKeys: Set<string>,
  validMerchantKeys?: Set<string>
): boolean {
  let changed = false;
  for (const id of Object.keys(cache.expenses)) {
    if (!validExpenseIds.has(id)) {
      delete cache.expenses[id];
      changed = true;
    }
  }
  for (const key of Object.keys(cache.seeds)) {
    if (!validSeedKeys.has(key)) {
      delete cache.seeds[key];
      changed = true;
    }
  }
  if (validMerchantKeys) {
    for (const key of Object.keys(cache.merchants)) {
      if (!validMerchantKeys.has(key)) {
        delete cache.merchants[key];
        changed = true;
      }
    }
  }
  return changed;
}

export function encodeVector(vector: number[]): string {
  return float32ToBase64(vector);
}

/** Test helper: encode without touching localStorage. */
export const __embeddingCodec = { float32ToBase64, base64ToFloat32, currentRevision };
