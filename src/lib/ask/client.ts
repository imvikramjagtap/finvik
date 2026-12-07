import { createFractionProgress, nextLoadPhase } from '@/lib/ai/progress';
import { clearAskFinvikCaches } from './cache';
import {
  ASK_DOWNLOAD_BYTES,
  ASK_MODEL_ID,
  getAskAppConfig,
} from './paths';
import { getAskFinvikEnabled, setAskFinvikEnabled } from './preference';
import { canUseWebGpu, getAskUnsupportedReason } from './support';
import type { AskChatMessage, AskStatus } from './types';

type WebLlmModule = typeof import('@mlc-ai/web-llm');
type Engine = Awaited<ReturnType<WebLlmModule['CreateWebWorkerMLCEngine']>>;

function looksLikeCacheOrFinish(text: string): boolean {
  const t = text.toLowerCase();
  return (
    t.includes('cache') ||
    t.includes('finish') ||
    t.includes('loading model') ||
    t.includes('start to')
  );
}

export class AskFinvikClient {
  private status: AskStatus = { state: 'off' };
  private listeners = new Set<(status: AskStatus) => void>();
  private worker: Worker | null = null;
  private engine: Engine | null = null;
  private enablePromise: Promise<void> | null = null;
  private generationId = 0;
  private webllmLoaded = false;

  getStatus(): AskStatus {
    return this.status;
  }

  private activeToken = 0;

  isGenerating(): boolean {
    return this.activeToken !== 0 && this.activeToken === this.generationId;
  }

  subscribe(listener: (status: AskStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(next: AskStatus): void {
    this.status = next;
    for (const listener of this.listeners) listener(next);
  }

  private teardown(): void {
    const engine = this.engine;
    this.engine = null;
    if (engine) {
      void engine.unload().catch(() => undefined);
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private async deleteWebLlmModelCache(): Promise<void> {
    if (!this.webllmLoaded) return;
    try {
      const webllm = await import('@mlc-ai/web-llm');
      await webllm.deleteModelAllInfoInCache(ASK_MODEL_ID, getAskAppConfig());
    } catch {
      // best-effort
    }
  }

  async enable(): Promise<void> {
    const unsupported = getAskUnsupportedReason();
    if (unsupported) {
      setAskFinvikEnabled(false);
      this.setStatus({ state: 'unsupported', message: unsupported });
      return;
    }

    const webgpuOk = await canUseWebGpu();
    if (!webgpuOk) {
      setAskFinvikEnabled(false);
      this.setStatus({
        state: 'unsupported',
        message: 'Not supported on this device — Ask finvik needs WebGPU.',
      });
      return;
    }

    if (this.status.state === 'ready' && this.engine) {
      setAskFinvikEnabled(true);
      return;
    }

    if (this.enablePromise) return this.enablePromise;

    setAskFinvikEnabled(true);
    const total = ASK_DOWNLOAD_BYTES;
    this.setStatus({ state: 'downloading', progress: 0, loaded: 0, total });

    this.enablePromise = (async () => {
      try {
        const webllm = await import('@mlc-ai/web-llm');
        this.webllmLoaded = true;
        if (this.status.state === 'off') return;

        const appConfig = getAskAppConfig();
        let cached = false;
        try {
          cached = await webllm.hasModelInCache(ASK_MODEL_ID, appConfig);
        } catch {
          cached = false;
        }

        if (cached) {
          this.setStatus({ state: 'loading' });
        }

        const fraction = createFractionProgress(total);
        let bytesDone = cached;

        this.worker = new Worker(new URL('./worker.ts', import.meta.url), {
          type: 'module',
        });

        this.engine = await webllm.CreateWebWorkerMLCEngine(
          this.worker,
          ASK_MODEL_ID,
          {
            appConfig,
            initProgressCallback: report => {
              if (this.status.state === 'off') return;
              const progress = fraction.fromFraction(report.progress);
              bytesDone =
                bytesDone ||
                report.progress >= 0.999 ||
                looksLikeCacheOrFinish(report.text || '');
              const phase = nextLoadPhase({
                bytesDone,
                sessionReady: false,
              });
              if (phase === 'preparing') {
                this.setStatus({ state: 'loading' });
              } else {
                this.setStatus({
                  state: 'downloading',
                  progress: progress.progress,
                  loaded: progress.loaded,
                  total: progress.total,
                });
              }
            },
          }
        );

        if (this.status.state !== 'downloading' && this.status.state !== 'loading') {
          this.teardown();
          return;
        }
        this.setStatus({ state: 'ready' });
      } catch (err) {
        const state = this.status.state;
        if (state === 'ready' || state === 'off') return;
        const message = err instanceof Error ? err.message : String(err);
        setAskFinvikEnabled(false);
        this.teardown();
        this.setStatus({ state: 'error', message });
      } finally {
        this.enablePromise = null;
      }
    })();

    return this.enablePromise;
  }

  async cancel(): Promise<void> {
    this.enablePromise = null;
    this.stopGeneration();
    this.teardown();
    await this.deleteWebLlmModelCache();
    await clearAskFinvikCaches();
    setAskFinvikEnabled(false);
    this.setStatus({ state: 'off' });
  }

  async remove(): Promise<void> {
    await this.cancel();
  }

  stopGeneration(): void {
    this.generationId += 1;
    this.activeToken = 0;
    try {
      this.engine?.interruptGenerate?.();
    } catch {
      // ignore
    }
  }

  async *chatStream(messages: AskChatMessage[]): AsyncGenerator<string> {
    if (!this.engine || this.status.state !== 'ready') {
      throw new Error('Ask finvik is not ready.');
    }
    const token = ++this.generationId;
    this.activeToken = token;
    try {
      const stream = await this.engine.chat.completions.create({
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        stream: true,
        temperature: 0.2,
        max_tokens: 512,
      });

      for await (const chunk of stream) {
        if (token !== this.generationId) break;
        const delta = chunk.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      }
    } finally {
      if (this.activeToken === token) this.activeToken = 0;
    }
  }
}

let singleton: AskFinvikClient | null = null;

export function getAskFinvikClient(): AskFinvikClient {
  if (!singleton) singleton = new AskFinvikClient();
  return singleton;
}

export async function shutdownAskFinvik(): Promise<void> {
  if (singleton) {
    await singleton.remove();
    singleton = null;
    return;
  }
  setAskFinvikEnabled(false);
  await clearAskFinvikCaches();
}

export function __resetAskFinvikClientForTests(): void {
  if (singleton) {
    void singleton.cancel();
  }
  singleton = null;
}

export function readStoredAskPreference(): boolean {
  return getAskFinvikEnabled();
}
