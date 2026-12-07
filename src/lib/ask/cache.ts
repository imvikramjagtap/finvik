import { ASK_CACHE_NAME, ASK_MODEL_ID } from './paths';

export async function clearAskFinvikCaches(): Promise<void> {
  try {
    const webllm = await import('@mlc-ai/web-llm');
    await webllm.deleteModelAllInfoInCache(ASK_MODEL_ID);
  } catch {
    // Module may not be loaded yet; fall through to Cache API sweep.
  }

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
