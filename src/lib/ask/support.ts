export function getAskUnsupportedReason(): string | null {
  if (typeof window === 'undefined') {
    return 'Ask finvik needs a browser environment.';
  }
  if (typeof Worker === 'undefined') {
    return 'This browser cannot run a background worker for Ask finvik.';
  }
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown | null> };
  };
  if (!nav.gpu) {
    return 'Not supported on this device — Ask finvik needs WebGPU.';
  }
  return null;
}

export async function canUseWebGpu(): Promise<boolean> {
  const nav = navigator as Navigator & {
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

export function isAskSupported(): boolean {
  return getAskUnsupportedReason() === null;
}
