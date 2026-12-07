export const ASK_DEVICE_LOST_MESSAGE =
  'The on-device model lost its GPU connection (often after the tab was in the background). Reload the model from cache and try again.';

export const ASK_CACHE_MISSING_MESSAGE =
  'The chat model is no longer in this browser’s cache. Open Settings to download Ask finvik again.';

export const ASK_VISIBILITY_STALE_MS = 5 * 60 * 1000;

export function errorText(err: unknown): string {
  if (err instanceof Error) {
    if (err.name && err.name !== 'Error') {
      return `${err.name}: ${err.message}`;
    }
    return err.message;
  }
  return String(err);
}

function isAbortError(err: unknown, text: string): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof Error && err.name === 'AbortError') return true;
  return /AbortError/i.test(text);
}

export function isDeviceLostOrDisposedError(err: unknown): boolean {
  const text = errorText(err);
  if (!text) return false;

  if (/already been disposed|Object has already been disposed/i.test(text)) {
    return true;
  }

  if (/GPUDevice\.lost|GPU device.*lost|Device was lost|device lost|WebGPU.*lost/i.test(text)) {
    return true;
  }

  if (isAbortError(err, text) && /mapAsync|Instance reference/i.test(text)) {
    return true;
  }

  return false;
}

export function formatAskFailureMessage(err: unknown): string {
  if (isDeviceLostOrDisposedError(err)) {
    return ASK_DEVICE_LOST_MESSAGE;
  }
  return errorText(err);
}
