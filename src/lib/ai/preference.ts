const KEY = 'myfintech_on_device_ai';

export function getOnDeviceAiEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
}

export function setOnDeviceAiEnabled(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(KEY, 'true');
    else localStorage.removeItem(KEY);
  } catch {
    // private / blocked storage — preference is best-effort
  }
}

export const ON_DEVICE_AI_STORAGE_KEY = KEY;
