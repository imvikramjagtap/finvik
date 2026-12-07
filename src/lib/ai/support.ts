export function getAiUnsupportedReason(): string | null {
  if (typeof window === 'undefined') {
    return 'On-device AI needs a browser environment.';
  }
  if (typeof Worker === 'undefined') {
    return 'This browser cannot run a background worker for on-device AI.';
  }
  if (typeof WebAssembly === 'undefined') {
    return 'This browser does not support WebAssembly, which on-device AI needs.';
  }
  return null;
}

export function isAiSupported(): boolean {
  return getAiUnsupportedReason() === null;
}
