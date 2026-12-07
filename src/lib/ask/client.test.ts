import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const interruptGenerate = vi.fn();
const unload = vi.fn(async () => undefined);
const createStream = vi.fn();

const CreateWebWorkerMLCEngine = vi.fn(async (_worker: Worker, _model: string, config?: {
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

describe('AskFinvikClient', () => {
  beforeEach(() => {
    localStorage.clear();
    MockWorker.instances = [];
    CreateWebWorkerMLCEngine.mockClear();
    deleteModelAllInfoInCache.mockClear();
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

  it('downloads then prepares then becomes ready', async () => {
    const client = new AskFinvikClient();
    const seen: string[] = [];
    client.subscribe(s => seen.push(s.state));

    await client.enable();

    expect(CreateWebWorkerMLCEngine).toHaveBeenCalled();
    expect(client.getStatus()).toEqual({ state: 'ready' });
    expect(preference.getAskFinvikEnabled()).toBe(true);
    expect(seen).toContain('downloading');
    expect(seen).toContain('loading');
    expect(seen).toContain('ready');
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

  it('exposes a shared singleton', () => {
    expect(getAskFinvikClient()).toBe(getAskFinvikClient());
  });
});

describe('Ask finvik off parity', () => {
  it('does not load WebLLM while the toggle key is absent', () => {
    expect(preference.getAskFinvikEnabled()).toBe(false);
    expect(CreateWebWorkerMLCEngine).not.toHaveBeenCalled();
  });
});
