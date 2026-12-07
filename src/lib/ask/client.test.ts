import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const interruptGenerate = vi.fn();
const unload = vi.fn(async () => undefined);
const createStream = vi.fn();
const hasModelInCache = vi.fn(async () => false);

const CreateWebWorkerMLCEngine = vi.fn(async (_worker: Worker, _model: string, config?: {
  appConfig?: unknown;
  initProgressCallback?: (report: { progress: number; text: string; timeElapsed: number }) => void;
}) => {
  config?.initProgressCallback?.({ progress: 0.4, text: 'Downloading…', timeElapsed: 1 });
  config?.initProgressCallback?.({ progress: 1, text: 'Finish loading', timeElapsed: 2 });
  return {
    chat: { completions: { create: createStream } },
    interruptGenerate,
    unload,
  };
});

const deleteModelAllInfoInCache = vi.fn(async () => undefined);

vi.mock('@mlc-ai/web-llm', () => ({
  CreateWebWorkerMLCEngine,
  deleteModelAllInfoInCache,
  hasModelInCache,
  WebWorkerMLCEngineHandler: class {
    onmessage() {}
  },
}));

class MockWorker {
  static instances: MockWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  terminated = false;
  constructor() {
    MockWorker.instances.push(this);
  }
  postMessage() {}
  terminate() {
    this.terminated = true;
  }
}

vi.stubGlobal('Worker', MockWorker);
vi.stubGlobal('navigator', {
  ...navigator,
  gpu: { requestAdapter: async () => ({}) },
});

const preference = await import('./preference');
const { AskFinvikClient, __resetAskFinvikClientForTests, getAskFinvikClient } =
  await import('./client');
const { ASK_MODEL_REVISION, ASK_MODEL_URL, getAskAppConfig } = await import('./paths');

describe('AskFinvikClient', () => {
  beforeEach(() => {
    localStorage.clear();
    MockWorker.instances = [];
    CreateWebWorkerMLCEngine.mockClear();
    deleteModelAllInfoInCache.mockClear();
    hasModelInCache.mockClear();
    hasModelInCache.mockResolvedValue(false);
    interruptGenerate.mockClear();
    unload.mockClear();
    createStream.mockReset();
    __resetAskFinvikClientForTests();
    vi.stubGlobal('caches', {
      keys: vi.fn(async () => ['webllm/model', 'other']),
      delete: vi.fn(async () => true),
    });
  });

  afterEach(() => {
    __resetAskFinvikClientForTests();
    localStorage.clear();
  });

  it('stays off until enable and keeps ask preference separate from embeddings', () => {
    const client = new AskFinvikClient();
    expect(client.getStatus()).toEqual({ state: 'off' });
    expect(preference.getAskFinvikEnabled()).toBe(false);
    expect(localStorage.getItem('myfintech_on_device_ai')).toBeNull();
  });

  it('downloads then prepares then becomes ready with a pinned appConfig', async () => {
    const client = new AskFinvikClient();
    const seen: string[] = [];
    client.subscribe(s => seen.push(s.state));

    await client.enable();

    expect(CreateWebWorkerMLCEngine).toHaveBeenCalled();
    const config = CreateWebWorkerMLCEngine.mock.calls[0]?.[2] as {
      appConfig: ReturnType<typeof getAskAppConfig>;
    };
    expect(config.appConfig.model_list[0].model).toBe(ASK_MODEL_URL);
    expect(config.appConfig.model_list[0].model).toContain(ASK_MODEL_REVISION);
    expect(client.getStatus()).toEqual({ state: 'ready' });
    expect(preference.getAskFinvikEnabled()).toBe(true);
    expect(seen).toContain('downloading');
    expect(seen).toContain('loading');
    expect(seen).toContain('ready');
  });

  it('shows loading instead of downloading when the model is already cached', async () => {
    hasModelInCache.mockResolvedValueOnce(true);
    const client = new AskFinvikClient();
    const seen: string[] = [];
    client.subscribe(s => seen.push(s.state));
    await client.enable();
    expect(seen.indexOf('loading')).toBeGreaterThan(-1);
    expect(seen.indexOf('loading')).toBeLessThan(seen.indexOf('ready'));
  });

  it('reports unsupported without WebGPU and offers no fallback', async () => {
    vi.stubGlobal('navigator', { ...navigator, gpu: undefined });
    const client = new AskFinvikClient();
    await client.enable();
    expect(client.getStatus().state).toBe('unsupported');
    expect(CreateWebWorkerMLCEngine).not.toHaveBeenCalled();
    expect(preference.getAskFinvikEnabled()).toBe(false);
    vi.stubGlobal('navigator', {
      ...navigator,
      gpu: { requestAdapter: async () => ({}) },
    });
  });

  it('cancel clears preference, terminates worker, and deletes model cache', async () => {
    const client = new AskFinvikClient();
    await client.enable();
    const worker = MockWorker.instances[0];
    await client.cancel();
    expect(client.getStatus()).toEqual({ state: 'off' });
    expect(preference.getAskFinvikEnabled()).toBe(false);
    expect(worker.terminated).toBe(true);
    expect(deleteModelAllInfoInCache).toHaveBeenCalled();
    const deleteArgs = deleteModelAllInfoInCache.mock.calls[0] as unknown as unknown[];
    expect(deleteArgs[1]).toEqual(getAskAppConfig());
  });

  it('streams chat tokens only when ready and supports stop', async () => {
    const client = new AskFinvikClient();
    await expect(
      (async () => {
        const out: string[] = [];
        for await (const t of client.chatStream([{ role: 'user', content: 'hi' }])) {
          out.push(t);
        }
        return out;
      })()
    ).rejects.toThrow(/not ready/i);

    await client.enable();
    createStream.mockImplementation(async function* () {
      yield { choices: [{ delta: { content: 'Hello' } }] };
      yield { choices: [{ delta: { content: ' world' } }] };
    });

    const parts: string[] = [];
    for await (const t of client.chatStream([{ role: 'user', content: 'hi' }])) {
      parts.push(t);
    }
    expect(parts.join('')).toBe('Hello world');

    client.stopGeneration();
    expect(interruptGenerate).toHaveBeenCalled();
  });

  it('stop then ask invalidates the previous stream token', async () => {
    const client = new AskFinvikClient();
    await client.enable();

    let releaseFirst: (() => void) | undefined;
    const firstGate = new Promise<void>(resolve => {
      releaseFirst = resolve;
    });

    createStream.mockImplementationOnce(async function* () {
      yield { choices: [{ delta: { content: 'old-' } }] };
      await firstGate;
      yield { choices: [{ delta: { content: 'stale' } }] };
    });

    const first: string[] = [];
    const firstPromise = (async () => {
      for await (const t of client.chatStream([{ role: 'user', content: 'one' }])) {
        first.push(t);
      }
    })();

    await vi.waitFor(() => expect(first).toEqual(['old-']));
    client.stopGeneration();

    createStream.mockImplementationOnce(async function* () {
      yield { choices: [{ delta: { content: 'new' } }] };
    });
    const second: string[] = [];
    for await (const t of client.chatStream([{ role: 'user', content: 'two' }])) {
      second.push(t);
    }
    expect(second.join('')).toBe('new');

    releaseFirst?.();
    await firstPromise;
    expect(first.join('')).toBe('old-');
  });

  it('exposes a shared singleton', () => {
    expect(getAskFinvikClient()).toBe(getAskFinvikClient());
  });

  it('tears down, recreates from cache, and retries once on device-lost errors before any token', async () => {
    hasModelInCache.mockResolvedValue(true);
    const client = new AskFinvikClient();
    await client.enable();
    expect(CreateWebWorkerMLCEngine).toHaveBeenCalledTimes(1);
    const firstWorker = MockWorker.instances[0];

    createStream
      .mockImplementationOnce(async function* () {
        throw new Error('The current Object has already been disposed');
        yield { choices: [{ delta: { content: 'unreachable' } }] };
      })
      .mockImplementationOnce(async function* () {
        yield { choices: [{ delta: { content: 'recovered' } }] };
      });

    const parts: string[] = [];
    for await (const t of client.chatStream([{ role: 'user', content: 'hi' }])) {
      parts.push(t);
    }

    expect(parts.join('')).toBe('recovered');
    expect(CreateWebWorkerMLCEngine).toHaveBeenCalledTimes(2);
    expect(firstWorker.terminated).toBe(true);
    expect(MockWorker.instances[1]?.terminated).toBe(false);
    expect(client.getStatus()).toEqual({ state: 'ready' });
    expect(unload).toHaveBeenCalled();
  });

  it('does not auto-retry after mid-stream device loss (avoids appending a second answer)', async () => {
    hasModelInCache.mockResolvedValue(true);
    const client = new AskFinvikClient();
    await client.enable();

    createStream.mockImplementationOnce(async function* () {
      yield { choices: [{ delta: { content: 'partial' } }] };
      throw new Error('The current Object has already been disposed');
    });

    const parts: string[] = [];
    await expect(async () => {
      for await (const t of client.chatStream([{ role: 'user', content: 'hi' }])) {
        parts.push(t);
      }
    }).rejects.toThrow(/GPU connection|Reload the model/i);

    expect(parts.join('')).toBe('partial');
    expect(CreateWebWorkerMLCEngine).toHaveBeenCalledTimes(1);
    expect(client.getStatus().state).toBe('error');
    expect(MockWorker.instances.every(w => w.terminated)).toBe(true);
  });

  it('shows a friendly error and does not reuse the engine after a failed retry', async () => {
    hasModelInCache.mockResolvedValue(true);
    const client = new AskFinvikClient();
    await client.enable();
    const disposed = new Error('The current Object has already been disposed');

    createStream.mockImplementation(async function* () {
      throw disposed;
      yield { choices: [{ delta: { content: 'unreachable' } }] };
    });

    await expect(async () => {
      const iter = client.chatStream([{ role: 'user', content: 'hi' }]);
      for await (const chunk of iter) {
        expect(chunk).toBeDefined();
      }
    }).rejects.toThrow(/GPU connection|Reload the model/i);

    expect(CreateWebWorkerMLCEngine).toHaveBeenCalledTimes(2);
    expect(client.getStatus().state).toBe('error');
    expect(MockWorker.instances.every(w => w.terminated)).toBe(true);
  });

  it('does not reinit after a short visibility hide', async () => {
    hasModelInCache.mockResolvedValue(true);
    const client = new AskFinvikClient();
    await client.enable();
    expect(CreateWebWorkerMLCEngine).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));

    createStream.mockImplementation(async function* () {
      yield { choices: [{ delta: { content: 'ok' } }] };
    });

    const parts: string[] = [];
    for await (const t of client.chatStream([{ role: 'user', content: 'hi' }])) {
      parts.push(t);
    }

    expect(parts.join('')).toBe('ok');
    expect(CreateWebWorkerMLCEngine).toHaveBeenCalledTimes(1);
    expect(client.getStatus()).toEqual({ state: 'ready' });
  });

  it('reinitializes lazily after a long visibility hide', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    hasModelInCache.mockResolvedValue(true);
    const client = new AskFinvikClient();
    await client.enable();
    expect(CreateWebWorkerMLCEngine).toHaveBeenCalledTimes(1);
    const firstWorker = MockWorker.instances[0];

    const { ASK_VISIBILITY_STALE_MS } = await import('./recovery');

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(ASK_VISIBILITY_STALE_MS + 1);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));

    createStream.mockImplementation(async function* () {
      yield { choices: [{ delta: { content: 'ok' } }] };
    });

    const parts: string[] = [];
    for await (const t of client.chatStream([{ role: 'user', content: 'hi' }])) {
      parts.push(t);
    }

    expect(parts.join('')).toBe('ok');
    expect(CreateWebWorkerMLCEngine).toHaveBeenCalledTimes(2);
    expect(firstWorker.terminated).toBe(true);
    expect(client.getStatus()).toEqual({ state: 'ready' });
    vi.useRealTimers();
  });

  it('refuses recover when the model is not in cache (no silent re-download)', async () => {
    const client = new AskFinvikClient();
    await client.enable();
    hasModelInCache.mockResolvedValue(false);
    CreateWebWorkerMLCEngine.mockClear();

    await client.recoverEngine();
    expect(CreateWebWorkerMLCEngine).not.toHaveBeenCalled();
    expect(client.getStatus().state).toBe('error');
    expect(client.getStatus()).toMatchObject({
      message: expect.stringMatching(/Settings|cache/i),
    });
  });

  it('honours Stop during recover and does not start a new stream', async () => {
    hasModelInCache.mockResolvedValue(true);
    const client = new AskFinvikClient();
    await client.enable();

    let releaseRecover: (() => void) | undefined;
    const recoverGate = new Promise<void>(resolve => {
      releaseRecover = resolve;
    });

    createStream.mockImplementationOnce(async function* () {
      throw new Error('The current Object has already been disposed');
      yield { choices: [{ delta: { content: 'unreachable' } }] };
    });

    CreateWebWorkerMLCEngine.mockImplementationOnce(
      async (_worker: Worker, _model: string, config?: {
        initProgressCallback?: (report: {
          progress: number;
          text: string;
          timeElapsed: number;
        }) => void;
      }) => {
        await recoverGate;
        config?.initProgressCallback?.({
          progress: 1,
          text: 'Finish loading',
          timeElapsed: 1,
        });
        return {
          chat: { completions: { create: createStream } },
          interruptGenerate,
          unload,
        };
      }
    );

    createStream.mockImplementationOnce(async function* () {
      yield { choices: [{ delta: { content: 'should-not-appear' } }] };
    });

    const parts: string[] = [];
    const run = (async () => {
      for await (const t of client.chatStream([{ role: 'user', content: 'hi' }])) {
        parts.push(t);
      }
    })();

    await vi.waitFor(() => expect(CreateWebWorkerMLCEngine).toHaveBeenCalledTimes(2));
    client.stopGeneration();
    releaseRecover?.();
    await run;
    expect(parts).toEqual([]);
    expect(client.getStatus().state).not.toBe('error');
  });

  it('honours Stop during retry without flipping to error', async () => {
    hasModelInCache.mockResolvedValue(true);
    const client = new AskFinvikClient();
    await client.enable();

    let releaseRetry: (() => void) | undefined;
    const retryGate = new Promise<void>(resolve => {
      releaseRetry = resolve;
    });

    createStream
      .mockImplementationOnce(async function* () {
        throw new Error('The current Object has already been disposed');
        yield { choices: [{ delta: { content: 'unreachable' } }] };
      })
      .mockImplementationOnce(async function* () {
        yield { choices: [{ delta: { content: 'retry-' } }] };
        await retryGate;
        yield { choices: [{ delta: { content: 'more' } }] };
      });

    const parts: string[] = [];
    const run = (async () => {
      for await (const t of client.chatStream([{ role: 'user', content: 'hi' }])) {
        parts.push(t);
      }
    })();

    await vi.waitFor(() => expect(parts).toEqual(['retry-']));
    client.stopGeneration();
    releaseRetry?.();
    await run;
    expect(parts.join('')).toBe('retry-');
    expect(client.getStatus().state).toBe('ready');
  });

  it('stops a stale stream from yielding after the engine is torn down', async () => {
    hasModelInCache.mockResolvedValue(true);
    const client = new AskFinvikClient();
    await client.enable();

    let release: (() => void) | undefined;
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });

    createStream.mockImplementationOnce(async function* () {
      yield { choices: [{ delta: { content: 'partial' } }] };
      await gate;
      yield { choices: [{ delta: { content: ' stale' } }] };
    });

    const parts: string[] = [];
    const run = (async () => {
      for await (const t of client.chatStream([{ role: 'user', content: 'one' }])) {
        parts.push(t);
      }
    })();

    await vi.waitFor(() => expect(parts).toEqual(['partial']));
    await client.recoverEngine();
    release?.();
    await run;
    expect(parts.join('')).toBe('partial');
  });
});


describe('Ask finvik off parity', () => {
  it('does not load WebLLM while the toggle key is absent', () => {
    expect(preference.getAskFinvikEnabled()).toBe(false);
    expect(CreateWebWorkerMLCEngine).not.toHaveBeenCalled();
  });
});
