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

const preference = await import('./preference');
const { OnDeviceAiClient, __resetOnDeviceAiClientForTests, getOnDeviceAiClient } =
  await import('./client');

describe('OnDeviceAiClient state machine', () => {
  beforeEach(() => {
    localStorage.clear();
    MockWorker.instances = [];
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

  it('moves through downloading → ready on successful init', async () => {
    const client = new OnDeviceAiClient();
    const seen: string[] = [];
    client.subscribe(s => seen.push(s.state));

    const enablePromise = client.enable();
    expect(client.getStatus().state).toBe('downloading');
    expect(preference.getOnDeviceAiEnabled()).toBe(true);

    const worker = MockWorker.instances[0];
    expect(worker).toBeTruthy();
    const initMsg = worker.messages[0] as { id: string; type: string };
    expect(initMsg.type).toBe('init');

    worker.emit({
      id: initMsg.id,
      type: 'progress',
      progress: 40,
      loaded: 4,
      total: 10,
    });
    expect(client.getStatus()).toEqual({
      state: 'downloading',
      progress: 40,
      loaded: 4,
      total: 10,
    });

    worker.emit({ id: initMsg.id, type: 'ready', device: 'wasm' });
    await enablePromise;

    expect(client.getStatus()).toEqual({ state: 'ready' });
    expect(seen).toContain('downloading');
    expect(seen).toContain('ready');
  });

  it('records error and clears preference when init fails', async () => {
    const client = new OnDeviceAiClient();
    const enablePromise = client.enable();
    const worker = MockWorker.instances[0];
    const initMsg = worker.messages[0] as { id: string };
    worker.emit({ id: initMsg.id, type: 'error', message: 'boom' });
    await enablePromise;

    expect(client.getStatus()).toEqual({ state: 'error', message: 'boom' });
    expect(preference.getOnDeviceAiEnabled()).toBe(false);
  });

  it('cancel aborts download, clears AI caches, and returns to off', async () => {
    const client = new OnDeviceAiClient();
    const enablePromise = client.enable();
    const worker = MockWorker.instances[0];
    await client.cancel();
    await expect(enablePromise).resolves.toBeUndefined();
    expect(client.getStatus()).toEqual({ state: 'off' });
    expect(preference.getOnDeviceAiEnabled()).toBe(false);
    expect(worker.terminated).toBe(true);
    expect(caches.delete).toHaveBeenCalledWith('on-device-ai');
    expect(caches.delete).toHaveBeenCalledWith('transformers-cache');
  });

  it('remove disposes the worker and clears AI caches', async () => {
    const client = new OnDeviceAiClient();
    const enablePromise = client.enable();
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
