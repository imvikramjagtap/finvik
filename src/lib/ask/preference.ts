const KEY = 'myfintech_ask_finvik';

export function getAskFinvikEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAskFinvikEnabled(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(KEY, 'true');
    else localStorage.removeItem(KEY);
  } catch {
    // private / blocked storage — preference is best-effort
  }
}

export const ASK_FINVIK_STORAGE_KEY = KEY;
