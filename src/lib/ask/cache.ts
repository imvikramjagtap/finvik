import { ASK_CACHE_NAME } from './paths';

/**
 * Clear Ask finvik browser caches without importing @mlc-ai/web-llm.
 * Callers that already loaded WebLLM should also run deleteModelAllInfoInCache.
 */
export async function clearAskFinvikCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(
          name =>
            name === ASK_CACHE_NAME ||
            name.includes('webllm') ||
            name.includes('mlc-ai') ||
            name.toLowerCase().includes('qwen')
        )
        .map(name => caches.delete(name))
    );
  } catch {
    // best-effort
  }
}
