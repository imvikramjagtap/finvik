import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import { LOCAL_MODEL_PATH, MODEL_ID, ONNX_WASM_PATH } from './paths';
import type { AiWorkerRequest, AiWorkerResponse } from './types';

type AiWorkerScope = {
  postMessage: (message: AiWorkerResponse) => void;
  navigator: Navigator;
  onmessage: ((event: MessageEvent<AiWorkerRequest>) => void) | null;
};

const workerScope = self as unknown as AiWorkerScope;

let extractor: FeatureExtractionPipeline | null = null;
let initGeneration = 0;

function post(message: AiWorkerResponse): void {
  workerScope.postMessage(message);
}

function configureEnv(): void {
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = LOCAL_MODEL_PATH;
  // Already inside a dedicated worker — no need for ORT's own proxy worker.
  if (env.backends.onnx.wasm) {
    env.backends.onnx.wasm.proxy = false;
    // Directory prefix so ORT resolves asyncify .mjs/.wasm on-origin (not jsDelivr).
    env.backends.onnx.wasm.wasmPaths = ONNX_WASM_PATH;
  }
}

async function canUseWebGpu(): Promise<boolean> {
  const nav = workerScope.navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown | null> };
  };
  if (!nav.gpu) return false;
  try {
    const adapter = await nav.gpu.requestAdapter();
    return adapter != null;
  } catch {
    return false;
  }
}

function progressHandler(requestId: string) {
  const fileLoaded = new Map<string, number>();
  const fileTotal = new Map<string, number>();

  return (info: {
    status?: string;
    file?: string;
    progress?: number;
    loaded?: number;
    total?: number;
  }) => {
    if (info.status === 'progress_total' && typeof info.progress === 'number') {
      post({
        id: requestId,
        type: 'progress',
        progress: Math.min(100, Math.max(0, info.progress)),
        loaded: 0,
        total: 0,
      });
      return;
    }

    if (info.status === 'progress' && info.file) {
      if (typeof info.loaded === 'number') fileLoaded.set(info.file, info.loaded);
      if (typeof info.total === 'number') fileTotal.set(info.file, info.total);

      let loaded = 0;
      let total = 0;
      for (const [file, t] of fileTotal) {
        total += t;
        loaded += fileLoaded.get(file) ?? 0;
      }
      const progress = total > 0 ? (loaded / total) * 100 : 0;
      post({
        id: requestId,
        type: 'progress',
        progress,
        loaded,
        total,
      });
    }
  };
}

async function createExtractor(
  device: 'webgpu' | 'wasm',
  requestId: string
): Promise<FeatureExtractionPipeline> {
  return pipeline('feature-extraction', MODEL_ID, {
    device,
    dtype: 'q8',
    progress_callback: progressHandler(requestId),
  }) as Promise<FeatureExtractionPipeline>;
}

async function init(requestId: string, generation: number): Promise<void> {
  configureEnv();

  const preferWebGpu = await canUseWebGpu();
  const order: Array<'webgpu' | 'wasm'> = preferWebGpu ? ['webgpu', 'wasm'] : ['wasm'];

  let lastError: unknown;
  for (const device of order) {
    if (generation !== initGeneration) return;
    try {
      extractor = await createExtractor(device, requestId);
      if (generation !== initGeneration) {
        await extractor.dispose();
        extractor = null;
        return;
      }
      post({ id: requestId, type: 'ready', device });
      return;
    } catch (err) {
      lastError = err;
      extractor = null;
    }
  }

  const message =
    lastError instanceof Error ? lastError.message : 'Failed to load the on-device model.';
  post({ id: requestId, type: 'error', message });
}

async function embed(requestId: string, texts: string[]): Promise<void> {
  if (!extractor) {
    post({ id: requestId, type: 'error', message: 'Model is not ready.' });
    return;
  }
  const output = await extractor(texts, { pooling: 'mean', normalize: true });
  const vectors = output.tolist() as number[][];
  post({ id: requestId, type: 'embed', vectors });
}

async function dispose(requestId: string): Promise<void> {
  initGeneration += 1;
  if (extractor) {
    try {
      await extractor.dispose();
    } catch {
      // already gone
    }
    extractor = null;
  }
  post({ id: requestId, type: 'disposed' });
}

workerScope.onmessage = (event: MessageEvent<AiWorkerRequest>) => {
  const msg = event.data;
  void (async () => {
    try {
      if (msg.type === 'init') {
        initGeneration += 1;
        const generation = initGeneration;
        await init(msg.id, generation);
        return;
      }
      if (msg.type === 'embed') {
        await embed(msg.id, msg.texts);
        return;
      }
      if (msg.type === 'dispose') {
        await dispose(msg.id);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      post({ id: msg.id, type: 'error', message });
    }
  })();
};
