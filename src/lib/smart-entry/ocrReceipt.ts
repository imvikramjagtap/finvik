import { parseReceiptOcr, type ParsedReceipt } from './parseReceipt';

const TESSERACT_BASE = '/tesseract';

export interface OcrProgress {
  status: string;
  progress: number;
}

export interface OcrControllers {
  cancel: () => void;
}

type TesseractWorker = {
  recognize: (image: Blob) => Promise<{ data: { text: string } }>;
  terminate: () => Promise<unknown>;
};

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

/** Downscale and grayscale a photo before OCR for speed. */
export async function prepareImageForOcr(
  file: Blob,
  maxWidth = 1280
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Could not prepare image for OCR');
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
  }
  ctx.putImageData(imageData, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      b => (b ? resolve(b) : reject(new Error('Failed to encode image'))),
      'image/jpeg',
      0.85
    );
  });
  return blob;
}

/**
 * Lazily load Tesseract.js and run English OCR with self-hosted worker/core/lang.
 * AbortSignal is honored during import, worker creation, and recognition.
 */
export async function runReceiptOcr(
  file: Blob,
  options: {
    now?: Date;
    onProgress?: (p: OcrProgress) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{ parsed: ParsedReceipt; controllers: OcrControllers }> {
  if (options.signal?.aborted) {
    throw abortError();
  }

  let cancelled = false;
  let worker: TesseractWorker | null = null;

  const cancel = () => {
    cancelled = true;
    if (worker) void worker.terminate();
  };

  const controllers: OcrControllers = { cancel };
  const onAbort = () => cancel();
  options.signal?.addEventListener('abort', onAbort, { once: true });

  const throwIfAborted = () => {
    if (cancelled || options.signal?.aborted) throw abortError();
  };

  try {
    const { createWorker } = await import('tesseract.js');
    throwIfAborted();

    worker = (await createWorker('eng', 1, {
      workerPath: `${TESSERACT_BASE}/worker.min.js`,
      corePath: TESSERACT_BASE,
      langPath: TESSERACT_BASE,
      gzip: true,
      workerBlobURL: false,
      logger: m => {
        if (cancelled || options.signal?.aborted) return;
        if (typeof m.progress === 'number') {
          options.onProgress?.({
            status: String(m.status ?? 'recognizing'),
            progress: m.progress,
          });
        }
      },
    })) as TesseractWorker;

    if (cancelled || options.signal?.aborted) {
      try {
        await worker.terminate();
      } catch {
        // already tearing down
      }
      worker = null;
      throw abortError();
    }

    const prepared = await prepareImageForOcr(file);
    throwIfAborted();

    const result = await worker.recognize(prepared);
    throwIfAborted();

    const text = result.data.text ?? '';
    const parsed = parseReceiptOcr(text, options.now ?? new Date());
    return { parsed, controllers };
  } finally {
    options.signal?.removeEventListener('abort', onAbort);
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // already terminated on cancel
      }
    }
  }
}
