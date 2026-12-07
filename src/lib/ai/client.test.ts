import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiWorkerResponse } from './types';

type WorkerHandler = (event: MessageEvent<AiWorkerResponse>) => void;

class MockWorker {
  static instances: MockWorker[] = [];
  onmessage: WorkerHandler | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;
  messages: unknown[] = [];

  constructor(public url: URL | string, public options?: WorkerOptions) {
    MockWorker.instances.push(this);
  }

  postMessage(data: unknown) {
    this.messages.push(data);
  }

  terminate() {
    this.terminated = true;
  }

  emit(data: AiWorkerResponse) {
    this.onmessage?.({ data } as MessageEvent<AiWorkerResponse>);
  }
}

vi.stubGlobal('Worker', MockWorker);

const prefetchRequiredAiAssets = vi.fn(
  async (
    onProgress: (p: { progress: number; loaded: number; total: number }) => void
  ) => {
    onProgress({ progress: 50, loaded: 25_000_000, total: 50_000_000 });
    onProgress({ progress: 100, loaded: 50_000_000, total: 50_000_000 });
  }
);

vi.mock('./prefetch', () => ({
  getAdvertisedDownloadBytes: () => 50_000_000,
  prefetchRequiredAiAssets: (
    onProgress: (p: { progress: number; loaded: number; total: number }) => void,
    signal?: AbortSignal
  ) =>
    (
      prefetchRequiredAiAssets as unknown as (
        onProgress: (p: { progress: number; loaded: number; total: number }) => void,
        signal?: AbortSignal
      ) => Promise<void>
    )(onProgress, signal),
}));

const preference = await import('./preference');
const { OnDeviceAiClient, __resetOnDeviceAiClientForTests, getOnDeviceAiClient } =
  await import('./client');

describe('OnDeviceAiClient state machine', () => {
  beforeEach(() => {
    localStorage.clear();
    MockWorker.instances = [];
    prefetchRequiredAiAssets.mockClear();
    prefetchRequiredAiAssets.mockImplementation(
      async (
        onProgress: (p: { progress: number; loaded: number; total: number }) => void
      ) => {
        onProgress({ progress: 50, loaded: 25_000_000, total: 50_000_000 });
        onProgress({ progress: 100, loaded: 50_000_000, total: 50_000_000 });
      }
    );
    __resetOnDeviceAiClientForTests();
    vi.stubGlobal('caches', {
      keys: vi.fn(async () => ['on-device-ai', 'transformers-cache', 'other']),
      delete: vi.fn(async () => true),
    });
  });

  afterEach(() => {
    __resetOnDeviceAiClientForTests();
    localStorage.clear();
  });

  it('starts off and stays off until enable', () => {
    const client = new OnDeviceAiClient();
    expect(client.getStatus()).toEqual({ state: 'off' });
    expect(preference.getOnDeviceAiEnabled()).toBe(false);
  });

  it('moves through downloading → loading → ready on successful init', async () => {
    const client = new OnDeviceAiClient();
    const seen: string[] = [];
    client.subscribe(s => seen.push(s.state));

    let resolvePrefetch: () => void = () => undefined;
    prefetchRequiredAiAssets.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolvePrefetch = resolve;
        })
    );

    const enablePromise = client.enable();
    expect(client.getStatus().state).toBe('downloading');
    expect(preference.getOnDeviceAiEnabled()).toBe(true);

    resolvePrefetch();
    await vi.waitFor(() => expect(client.getStatus().state).toBe('loading'));

    const worker = MockWorker.instances[0];
    expect(worker).toBeTruthy();
    const initMsg = worker.messages[0] as { id: string; type: string };
    expect(initMsg.type).toBe('init');

    worker.emit({ id: initMsg.id, type: 'ready', device: 'wasm' });
    await enablePromise;

    expect(client.getStatus()).toEqual({ state: 'ready' });
    expect(seen).toContain('downloading');
    expect(seen).toContain('loading');
    expect(seen).toContain('ready');
  });

  it('ignores worker progress so a single file cannot claim full download', async () => {
    const client = new OnDeviceAiClient();
    let resolvePrefetch: () => void = () => undefined;
    prefetchRequiredAiAssets.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolvePrefetch = resolve;
        })
    );

    const enablePromise = client.enable();
    expect(client.getStatus()).toMatchObject({
      state: 'downloading',
      loaded: 0,
      total: 50_000_000,
    });

    resolvePrefetch();
    await vi.waitFor(() => expect(MockWorker.instances[0]).toBeTruthy());
    const worker = MockWorker.instances[0];
    const initMsg = worker.messages[0] as { id: string };

    worker.emit({
      id: initMsg.id,
      type: 'progress',
      progress: 100,
      loaded: 22_600_000,
      total: 22_600_000,
    });
    expect(client.getStatus().state).toBe('loading');

    worker.emit({ id: initMsg.id, type: 'ready', device: 'wasm' });
    await enablePromise;
    expect(client.getStatus()).toEqual({ state: 'ready' });
  });

  it('records error and clears preference when init fails', async () => {
    const client = new OnDeviceAiClient();
    const enablePromise = client.enable();
    await vi.waitFor(() => expect(MockWorker.instances[0]).toBeTruthy());
    const worker = MockWorker.instances[0];
    const initMsg = worker.messages[0] as { id: string };
    worker.emit({ id: initMsg.id, type: 'error', message: 'boom' });
    await enablePromise;

    expect(client.getStatus()).toEqual({ state: 'error', message: 'boom' });
    expect(preference.getOnDeviceAiEnabled()).toBe(false);
  });

  it('cancel aborts download, clears AI caches, and returns to off', async () => {
    const client = new OnDeviceAiClient();
    let resolvePrefetch: () => void = () => undefined;
    prefetchRequiredAiAssets.mockImplementationOnce(
      (_onProgress, signal?: AbortSignal) =>
        new Promise<void>((resolve, reject) => {
          resolvePrefetch = () => {
            if (signal?.aborted) reject(new DOMException('Aborted', 'AbortError'));
            else resolve();
          };
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        })
    );

    const enablePromise = client.enable();
    const cancelPromise = client.cancel();
    resolvePrefetch();
    await expect(enablePromise).resolves.toBeUndefined();
    await cancelPromise;
    expect(client.getStatus()).toEqual({ state: 'off' });
    expect(preference.getOnDeviceAiEnabled()).toBe(false);
    expect(caches.delete).toHaveBeenCalledWith('on-device-ai');
    expect(caches.delete).toHaveBeenCalledWith('transformers-cache');
  });

  it('remove disposes the worker and clears AI caches', async () => {
    const client = new OnDeviceAiClient();
    const enablePromise = client.enable();
    await vi.waitFor(() => expect(MockWorker.instances[0]).toBeTruthy());
    const worker = MockWorker.instances[0];
    const initMsg = worker.messages[0] as { id: string };
    worker.emit({ id: initMsg.id, type: 'ready', device: 'webgpu' });
    await enablePromise;

    const removePromise = client.remove();
    const disposeMsg = worker.messages.find(
      (m): m is { id: string; type: string } =>
        typeof m === 'object' && m !== null && (m as { type: string }).type === 'dispose'
    );
    expect(disposeMsg).toBeTruthy();
    worker.emit({ id: disposeMsg!.id, type: 'disposed' });
    await removePromise;

    expect(client.getStatus()).toEqual({ state: 'off' });
    expect(preference.getOnDeviceAiEnabled()).toBe(false);
    expect(caches.delete).toHaveBeenCalledWith('on-device-ai');
    expect(caches.delete).toHaveBeenCalledWith('transformers-cache');
  });

  it('embed returns vectors only when ready', async () => {
    const client = new OnDeviceAiClient();
    await expect(client.embed(['coffee'])).rejects.toThrow(/not ready/i);

    const enablePromise = client.enable();
    await vi.waitFor(() => expect(MockWorker.instances[0]).toBeTruthy());
    const worker = MockWorker.instances[0];
    const initMsg = worker.messages[0] as { id: string };
    worker.emit({ id: initMsg.id, type: 'ready', device: 'wasm' });
    await enablePromise;

    const embedPromise = client.embed(['coffee', 'uber']);
    const embedMsg = worker.messages.find(
      (m): m is { id: string; type: string; texts: string[] } =>
        typeof m === 'object' && m !== null && (m as { type: string }).type === 'embed'
    );
    expect(embedMsg?.texts).toEqual(['coffee', 'uber']);
    worker.emit({
      id: embedMsg!.id,
      type: 'embed',
      vectors: [
        [0.1, 0.2],
        [0.3, 0.4],
      ],
    });
    await expect(embedPromise).resolves.toEqual([
      [0.1, 0.2],
      [0.3, 0.4],
    ]);
  });

  it('exposes a shared singleton via getOnDeviceAiClient', () => {
    expect(getOnDeviceAiClient()).toBe(getOnDeviceAiClient());
  });
});
