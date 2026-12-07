import { clearOnDeviceAiCaches } from './cache';
import { getOnDeviceAiEnabled, setOnDeviceAiEnabled } from './preference';
import { getAiUnsupportedReason } from './support';
import type { AiStatus, AiWorkerRequest, AiWorkerResponse } from './types';

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
};

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class OnDeviceAiClient {
  private status: AiStatus = { state: 'off' };
  private listeners = new Set<(status: AiStatus) => void>();
  private worker: Worker | null = null;
  private pending = new Map<string, Pending>();
  private enablePromise: Promise<void> | null = null;

  getStatus(): AiStatus {
    return this.status;
  }

  subscribe(listener: (status: AiStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(next: AiStatus): void {
    this.status = next;
    for (const listener of this.listeners) listener(next);
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<AiWorkerResponse>) => {
      this.handleWorkerMessage(event.data);
    };
    worker.onerror = event => {
      const message = event.message || 'On-device AI worker failed.';
      this.rejectAll(message);
      this.setStatus({ state: 'error', message });
      this.teardownWorker();
      this.enablePromise = null;
    };
    this.worker = worker;
    return worker;
  }

  private teardownWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private rejectAll(message: string): void {
    for (const [, p] of this.pending) p.reject(new Error(message));
    this.pending.clear();
  }

  private request<T>(message: AiWorkerRequest): Promise<T> {
    const worker = this.ensureWorker();
    return new Promise<T>((resolve, reject) => {
      this.pending.set(message.id, {
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      worker.postMessage(message);
    });
  }

  private handleWorkerMessage(msg: AiWorkerResponse): void {
    if (msg.type === 'progress') {
      if (this.status.state === 'downloading' || this.status.state === 'off') {
        this.setStatus({
          state: 'downloading',
          progress: msg.progress,
          loaded: msg.loaded,
          total: msg.total,
        });
      }
      return;
    }

    const pending = this.pending.get(msg.id);
    if (!pending) return;
    this.pending.delete(msg.id);

    if (msg.type === 'error') {
      pending.reject(new Error(msg.message));
      return;
    }
    if (msg.type === 'ready') {
      pending.resolve(msg.device);
      return;
    }
    if (msg.type === 'embed') {
      pending.resolve(msg.vectors);
      return;
    }
    if (msg.type === 'disposed') {
      pending.resolve(undefined);
    }
  }

  async enable(): Promise<void> {
    const unsupported = getAiUnsupportedReason();
    if (unsupported) {
      setOnDeviceAiEnabled(false);
      this.setStatus({ state: 'unsupported', message: unsupported });
      return;
    }

    if (this.status.state === 'ready') {
      setOnDeviceAiEnabled(true);
      return;
    }

    if (this.enablePromise) return this.enablePromise;

    setOnDeviceAiEnabled(true);
    this.setStatus({ state: 'downloading', progress: 0, loaded: 0, total: 0 });

    this.enablePromise = (async () => {
      try {
        await this.request<'webgpu' | 'wasm'>({ id: createId(), type: 'init' });
        if (this.status.state === 'off') return;
        this.setStatus({ state: 'ready' });
      } catch (err) {
        if (this.status.state === 'off') return;
        const message = err instanceof Error ? err.message : String(err);
        setOnDeviceAiEnabled(false);
        this.setStatus({ state: 'error', message });
        this.teardownWorker();
      } finally {
        this.enablePromise = null;
      }
    })();

    return this.enablePromise;
  }

  async cancel(): Promise<void> {
    this.enablePromise = null;
    this.rejectAll('Cancelled');
    this.teardownWorker();
    await clearOnDeviceAiCaches();
    setOnDeviceAiEnabled(false);
    this.setStatus({ state: 'off' });
  }

  async remove(): Promise<void> {
    this.enablePromise = null;
    this.rejectAll('Removed');
    try {
      if (this.worker) {
        await this.request({ id: createId(), type: 'dispose' });
      }
    } catch {
      // worker may already be gone
    }
    this.teardownWorker();
    await clearOnDeviceAiCaches();
    setOnDeviceAiEnabled(false);
    this.setStatus({ state: 'off' });
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (this.status.state !== 'ready') {
      throw new Error('On-device AI is not ready.');
    }
    return this.request<number[][]>({ id: createId(), type: 'embed', texts });
  }
}

let singleton: OnDeviceAiClient | null = null;

export function getOnDeviceAiClient(): OnDeviceAiClient {
  if (!singleton) singleton = new OnDeviceAiClient();
  return singleton;
}

/** Tear down a running worker, clear caches, and drop the preference. */
export async function shutdownOnDeviceAi(): Promise<void> {
  if (singleton) {
    await singleton.remove();
    singleton = null;
    return;
  }
  setOnDeviceAiEnabled(false);
  await clearOnDeviceAiCaches();
}

/** Test helper — resets the module singleton. */
export function __resetOnDeviceAiClientForTests(): void {
  if (singleton) {
    void singleton.cancel();
  }
  singleton = null;
}

export function readStoredAiPreference(): boolean {
  return getOnDeviceAiEnabled();
}
