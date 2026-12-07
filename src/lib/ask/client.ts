import { createFractionProgress, nextLoadPhase } from '@/lib/ai/progress';
import { clearAskFinvikCaches } from './cache';
import {
  ASK_DOWNLOAD_BYTES,
  ASK_MODEL_ID,
  getAskAppConfig,
} from './paths';
import { getAskFinvikEnabled, setAskFinvikEnabled } from './preference';
import {
  ASK_DEVICE_LOST_MESSAGE,
  formatAskFailureMessage,
  isDeviceLostOrDisposedError,
} from './recovery';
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
  private activeToken = 0;
  private webllmLoaded = false;
  /** Set when the tab may have lost the GPU while hidden; cleared on reinit. */
  private deviceMayBeStale = false;
  private visibilityBound = false;

  getStatus(): AskStatus {
    return this.status;
  }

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

  private onVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden' && this.engine) {
      this.deviceMayBeStale = true;
    }
  };

  private bindVisibility(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.visibilityBound = true;
  }

  private unbindVisibility(): void {
    if (!this.visibilityBound || typeof document === 'undefined') return;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.visibilityBound = false;
  }

  /**
   * Drop engine + worker references so a disposed instance is never reused.
   * In-flight streams stop via the engine identity check in streamOnce.
   */
  private teardown(): void {
    this.activeToken = 0;
    const engine = this.engine;
    this.engine = null;
    if (engine) {
      try {
        engine.interruptGenerate?.();
      } catch {
        // disposed engines may throw here
      }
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

  /**
   * Tear down a dead engine and load a fresh one from Cache Storage
   * (no full re-download when the model is already cached).
   */
  async recoverEngine(): Promise<void> {
    this.enablePromise = null;
    this.deviceMayBeStale = false;
    this.teardown();
    this.setStatus({ state: 'loading' });
    await this.enable({ recover: true });
  }

  async enable(options?: { recover?: boolean }): Promise<void> {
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

    if (!options?.recover && this.status.state === 'ready' && this.engine) {
      setAskFinvikEnabled(true);
      this.bindVisibility();
      return;
    }

    if (this.enablePromise) return this.enablePromise;

    setAskFinvikEnabled(true);
    const total = ASK_DOWNLOAD_BYTES;
    if (options?.recover || this.status.state === 'loading') {
      this.setStatus({ state: 'loading' });
    } else {
      this.setStatus({ state: 'downloading', progress: 0, loaded: 0, total });
    }

    this.enablePromise = (async () => {
      try {
        const webllm = await import('@mlc-ai/web-llm');
        this.webllmLoaded = true;
        if (this.status.state === 'off') return;

        const appConfig = getAskAppConfig();
        let cached = Boolean(options?.recover);
        try {
          cached = cached || (await webllm.hasModelInCache(ASK_MODEL_ID, appConfig));
        } catch {
          cached = Boolean(options?.recover);
        }

        if (cached) {
          this.setStatus({ state: 'loading' });
        }

        const fraction = createFractionProgress(total);
        let bytesDone = cached;

        // Always start from a clean worker; never attach to a disposed one.
        if (this.worker || this.engine) {
          this.teardown();
          if (cached) this.setStatus({ state: 'loading' });
        }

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
        this.deviceMayBeStale = false;
        this.bindVisibility();
        this.setStatus({ state: 'ready' });
      } catch (err) {
        const state = this.status.state;
        if (state === 'ready' || state === 'off') return;
        const message = isDeviceLostOrDisposedError(err)
          ? ASK_DEVICE_LOST_MESSAGE
          : err instanceof Error
            ? err.message
            : String(err);
        if (!options?.recover) {
          setAskFinvikEnabled(false);
        }
        this.teardown();
        this.unbindVisibility();
        this.setStatus({ state: 'error', message });
      } finally {
        this.enablePromise = null;
      }
    })();

    return this.enablePromise;
  }

  async cancel(): Promise<void> {
    this.enablePromise = null;
    this.deviceMayBeStale = false;
    this.stopGeneration();
    this.teardown();
    this.unbindVisibility();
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
      // ignore disposed / interrupt races
    }
  }

  private async ensureEngineForChat(): Promise<void> {
    if (this.enablePromise) {
      await this.enablePromise;
    }

    const state = this.status.state;
    if (state === 'off' || state === 'unsupported') {
      throw new Error('Ask finvik is not ready.');
    }

    const needsRecover =
      this.deviceMayBeStale ||
      !this.engine ||
      state === 'error' ||
      (state === 'ready' && !this.engine);

    if (needsRecover) {
      await this.recoverEngine();
    }

    if (!this.engine || this.status.state !== 'ready') {
      throw new Error(
        this.status.state === 'error' && 'message' in this.status
          ? this.status.message
          : 'Ask finvik is not ready.'
      );
    }
  }

  private async *streamOnce(
    messages: AskChatMessage[],
    token: number
  ): AsyncGenerator<string> {
    const engine = this.engine;
    if (!engine) {
      throw new Error('Ask finvik is not ready.');
    }

    const stream = await engine.chat.completions.create({
      messages: messages.map(m => ({ role: m.role, content: m.content })),
      stream: true,
      temperature: 0.2,
      max_tokens: 512,
    });

    for await (const chunk of stream) {
      if (token !== this.generationId) break;
      // Engine was torn down mid-stream (recover / cancel / unmount).
      if (!this.engine || this.engine !== engine) break;
      const delta = chunk.choices?.[0]?.delta?.content;
      if (delta) yield delta;
    }
  }

  async *chatStream(messages: AskChatMessage[]): AsyncGenerator<string> {
    await this.ensureEngineForChat();

    let token = ++this.generationId;
    this.activeToken = token;

    try {
      try {
        yield* this.streamOnce(messages, token);
        return;
      } catch (err) {
        if (token !== this.generationId) return;
        if (!isDeviceLostOrDisposedError(err)) throw err;

        await this.recoverEngine();
        if (token !== this.generationId) return;

        token = ++this.generationId;
        this.activeToken = token;
        try {
          yield* this.streamOnce(messages, token);
        } catch (retryErr) {
          this.teardown();
          this.unbindVisibility();
          const message = formatAskFailureMessage(retryErr);
          this.setStatus({ state: 'error', message });
          throw Object.assign(new Error(message), { cause: retryErr });
        }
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
