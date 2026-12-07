/** User-facing copy when WebGPU / the engine dies after a background tab or OS reclaim. */
export const ASK_DEVICE_LOST_MESSAGE =
  'The on-device model lost its GPU connection (often after the tab was in the background). Reload the model from cache and try again.';

const DEVICE_LOST_PATTERNS: RegExp[] = [
  /mapAsync/i,
  /external Instance reference no longer exists/i,
  /already been disposed/i,
  /Object has already been disposed/i,
  /GPUDevice\.lost/i,
  /GPU device.*lost/i,
  /device lost/i,
  /Device was lost/i,
  /WebGPU.*lost/i,
  /Instance reference/i,
  /GPUBuffer/i,
];

export function errorText(err: unknown): string {
  if (err instanceof Error) {
    // Keep AbortError / DOMException names — they help pattern matching.
    if (err.name && err.name !== 'Error') {
      return `${err.name}: ${err.message}`;
    }
    return err.message;
  }
  return String(err);
}

/**
 * Detects WebGPU device-lost / disposed-engine failures that mean the
 * current MLC engine and worker must be torn down and recreated.
 */
export function isDeviceLostOrDisposedError(err: unknown): boolean {
  const text = errorText(err);
  if (!text) return false;

  if (err instanceof DOMException && err.name === 'AbortError') {
    if (/mapAsync|GPUBuffer|Instance reference|disposed/i.test(text)) {
      return true;
    }
  }

  if (err instanceof Error && /AbortError/i.test(err.name)) {
    if (/mapAsync|GPUBuffer|Instance reference|disposed/i.test(text)) {
      return true;
    }
  }

  return DEVICE_LOST_PATTERNS.some(pattern => pattern.test(text));
}

/** Prefer a friendly message for device-lost; otherwise keep the original text. */
export function formatAskFailureMessage(err: unknown): string {
  if (isDeviceLostOrDisposedError(err)) {
    return ASK_DEVICE_LOST_MESSAGE;
  }
  return errorText(err);
}
