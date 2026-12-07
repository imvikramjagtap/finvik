import { AI_CACHE_NAME, TRANSFORMERS_CACHE_KEY } from './paths';
import { clearEmbeddingCache } from '@/lib/smart-category/embeddingCache';

export async function clearOnDeviceAiCaches(): Promise<void> {
  clearEmbeddingCache();

  if (typeof caches === 'undefined') return;
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter(
        name =>
          name === AI_CACHE_NAME ||
          name === TRANSFORMERS_CACHE_KEY ||
          name.includes('transformers')
      )
      .map(name => caches.delete(name))
  );
}
