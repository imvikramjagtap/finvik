export type ManifestSizedFile = {
  path: string;
  bytes: number;
  required?: boolean;
};

export type AggregateProgress = {
  loaded: number;
  total: number;
  progress: number;
};

function basename(path: string): string {
  const cleaned = path.split('?')[0] ?? path;
  const parts = cleaned.split('/');
  return parts[parts.length - 1] || cleaned;
}

/** Required download bytes — matches asset-manifest totalBytes. */
export function requiredDownloadBytes(files: ManifestSizedFile[]): number {
  return files
    .filter(file => file.required !== false)
    .reduce((sum, file) => sum + file.bytes, 0);
}

/**
 * Aggregate download progress across every tracked file.
 * Uses manifest sizes as the denominator so the UI matches the advertised total.
 * Progress never decreases.
 */
export function createDownloadAggregator(files: ManifestSizedFile[]) {
  const tracked = files.filter(file => file.required !== false);
  const expected = new Map<string, number>();
  const aliases = new Map<string, string>();

  for (const file of tracked) {
    expected.set(file.path, file.bytes);
    aliases.set(file.path, file.path);
    aliases.set(basename(file.path), file.path);
  }

  const loadedMap = new Map<string, number>();
  let peakProgress = 0;

  function resolveKey(fileRef: string): string | null {
    if (expected.has(fileRef)) return fileRef;
    const byAlias = aliases.get(fileRef) ?? aliases.get(basename(fileRef));
    if (byAlias && expected.has(byAlias)) return byAlias;
    for (const path of expected.keys()) {
      if (fileRef.endsWith(path) || path.endsWith(fileRef) || fileRef.includes(basename(path))) {
        return path;
      }
    }
    return null;
  }

  function snapshot(): AggregateProgress {
    let loaded = 0;
    let total = 0;
    for (const [path, size] of expected) {
      total += size;
      loaded += Math.min(loadedMap.get(path) ?? 0, size);
    }
    const raw = total > 0 ? (loaded / total) * 100 : 0;
    peakProgress = Math.max(peakProgress, raw);
    return { loaded, total, progress: peakProgress };
  }

  function setFileProgress(fileRef: string, loadedBytes: number): AggregateProgress {
    const key = resolveKey(fileRef);
    if (!key) return snapshot();
    const max = expected.get(key) ?? 0;
    const prev = loadedMap.get(key) ?? 0;
    loadedMap.set(key, Math.max(prev, Math.min(Math.max(0, loadedBytes), max)));
    return snapshot();
  }

  function markFileComplete(fileRef: string): AggregateProgress {
    const key = resolveKey(fileRef);
    if (!key) return snapshot();
    loadedMap.set(key, expected.get(key) ?? 0);
    return snapshot();
  }

  function markAllComplete(): AggregateProgress {
    for (const [path, size] of expected) {
      loadedMap.set(path, size);
    }
    return snapshot();
  }

  return {
    paths: [...expected.keys()],
    setFileProgress,
    markFileComplete,
    markAllComplete,
    snapshot,
  };
}

/**
 * Map a 0–1 fraction (e.g. WebLLM init progress) onto a fixed byte total.
 * Progress never decreases.
 */
export function createFractionProgress(totalBytes: number) {
  let peakProgress = 0;
  return {
    fromFraction(fraction: number): AggregateProgress {
      const clamped = Math.min(1, Math.max(0, fraction));
      const loaded = Math.round(clamped * totalBytes);
      peakProgress = Math.max(peakProgress, clamped * 100);
      return { loaded, total: totalBytes, progress: peakProgress };
    },
  };
}

export type LoadPhase = 'downloading' | 'preparing' | 'ready';

/** Derive UI phase from download completion + session readiness. */
export function nextLoadPhase(opts: {
  bytesDone: boolean;
  sessionReady: boolean;
}): LoadPhase {
  if (opts.sessionReady) return 'ready';
  if (opts.bytesDone) return 'preparing';
  return 'downloading';
}
