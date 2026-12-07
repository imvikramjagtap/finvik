import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMBEDDING_CACHE_KEY } from '@/lib/smart-category/embeddingCache';
import { AI_CATEGORY_STATS_KEY } from '@/lib/smart-category/stats';

describe('resetData clears AI category local keys', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('removes embedding cache, ask key, and suggestion stats before shutdown', async () => {
    localStorage.setItem(EMBEDDING_CACHE_KEY, '{"format":2}');
    localStorage.setItem(AI_CATEGORY_STATS_KEY, '{"accepted":1,"shown":2}');
    localStorage.setItem('myfintech_on_device_ai', 'true');
    localStorage.setItem('myfintech_ask_finvik', 'true');

    const reload = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, reload },
    });

    const shutdownOnDeviceAi = vi.fn(async () => undefined);
    const shutdownAskFinvik = vi.fn(async () => undefined);
    vi.doMock('@/lib/ai/client', () => ({ shutdownOnDeviceAi }));
    vi.doMock('@/lib/ask/client', () => ({ shutdownAskFinvik }));

    const { useAppStore } = await import('./useAppStore');
    useAppStore.getState().resetData();

    expect(localStorage.getItem(EMBEDDING_CACHE_KEY)).toBeNull();
    expect(localStorage.getItem(AI_CATEGORY_STATS_KEY)).toBeNull();
    expect(localStorage.getItem('myfintech_on_device_ai')).toBeNull();
    expect(localStorage.getItem('myfintech_ask_finvik')).toBeNull();
  });
});
