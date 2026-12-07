import assetManifest from './asset-manifest.json';
import { AI_CACHE_NAME } from './paths';
import {
  createDownloadAggregator,
  requiredDownloadBytes,
  type AggregateProgress,
  type ManifestSizedFile,
} from './progress';

async function openAiCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(AI_CACHE_NAME);
  } catch {
    return null;
  }
}

async function cacheHas(cache: Cache | null, path: string): Promise<boolean> {
  if (!cache) return false;
  const absolute = new URL(path, self.location.origin).href;
  const hit = (await cache.match(path)) ?? (await cache.match(absolute));
  return hit != null;
}

async function putInCache(cache: Cache | null, path: string, response: Response): Promise<void> {
  if (!cache) return;
  try {
    await cache.put(path, response.clone());
  } catch {
    try {
      const absolute = new URL(path, self.location.origin).href;
      await cache.put(absolute, response.clone());
    } catch {
      // Quota or opaque response — download still succeeded for this session.
    }
  }
}

async function readWithProgress(
  response: Response,
  expectedBytes: number,
  onBytes: (loaded: number) => void,
  signal?: AbortSignal
): Promise<Blob> {
  if (!response.body) {
    const blob = await response.blob();
    onBytes(blob.size || expectedBytes);
    return blob;
  }

  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let loaded = 0;

  while (true) {
    if (signal?.aborted) {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      throw new DOMException('Aborted', 'AbortError');
    }
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      onBytes(loaded);
    }
  }

  if (loaded < expectedBytes) onBytes(expectedBytes);
  return new Blob(chunks);
}

export function getAdvertisedDownloadBytes(): number {
  return assetManifest.totalBytes ?? requiredDownloadBytes(assetManifest.files as ManifestSizedFile[]);
}

/**
 * Ensure every required manifest file is present in the on-device-ai cache,
 * reporting aggregate progress against manifest sizes. Cached files count as done.
 */
export async function prefetchRequiredAiAssets(
  onProgress: (progress: AggregateProgress) => void,
  signal?: AbortSignal
): Promise<void> {
  const files = (assetManifest.files as ManifestSizedFile[]).filter(
    file => file.required !== false
  );
  const aggregator = createDownloadAggregator(files);
  onProgress(aggregator.snapshot());

  const cache = await openAiCache();

  for (const file of files) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (await cacheHas(cache, file.path)) {
      onProgress(aggregator.markFileComplete(file.path));
    }
  }

  for (const file of files) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (await cacheHas(cache, file.path)) continue;

    const response = await fetch(file.path, { signal, credentials: 'same-origin' });
    if (!response.ok) {
      throw new Error(`Failed to download ${file.path} (${response.status})`);
    }

    const blob = await readWithProgress(
      response,
      file.bytes,
      loaded => onProgress(aggregator.setFileProgress(file.path, loaded)),
      signal
    );

    const headers = new Headers(response.headers);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/octet-stream');
    }
    headers.set('Content-Length', String(blob.size));
    await putInCache(cache, file.path, new Response(blob, { status: 200, headers }));
    onProgress(aggregator.markFileComplete(file.path));
  }

  onProgress(aggregator.markAllComplete());
}
