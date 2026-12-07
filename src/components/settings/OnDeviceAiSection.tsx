import { useEffect, useRef, useState, type ElementType } from 'react';
import { Brain, Check, Loader2, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AiStatus } from '@/lib/ai/types';
import type { OnDeviceAiClient } from '@/lib/ai/client';
import assetManifest from '@/lib/ai/asset-manifest.json';
import { clearOnDeviceAiCaches } from '@/lib/ai/cache';
import { formatBytes } from '@/lib/ai/format';
import { getOnDeviceAiEnabled, setOnDeviceAiEnabled } from '@/lib/ai/preference';
import { getAiUnsupportedReason } from '@/lib/ai/support';
import { formatAiCategoryStats, getAiCategoryStats } from '@/lib/smart-category/stats';

function SectionHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-center gap-3 mb-5">
      <div className="w-9 h-9 rounded-xl bg-violet-500/20 flex items-center justify-center">
        <Icon className="w-4 h-4 text-violet-400" />
      </div>
      <div>
        <h2 className="font-semibold text-app-fg text-base">{title}</h2>
        <p className="text-xs text-[hsl(215,20%,45%)]">{description}</p>
      </div>
    </div>
  );
}

const cardCls = 'rounded-2xl border border-app-border bg-app-card p-6 animate-fade-in';

export default function OnDeviceAiSection() {
  const unsupportedReason = getAiUnsupportedReason();
  const [enabled, setEnabled] = useState(() => getOnDeviceAiEnabled() && !unsupportedReason);
  const [status, setStatus] = useState<AiStatus>(() => {
    if (unsupportedReason) return { state: 'unsupported', message: unsupportedReason };
    return { state: 'off' };
  });
  const [client, setClient] = useState<OnDeviceAiClient | null>(null);
  const [busy, setBusy] = useState(false);
  const clientRef = useRef<OnDeviceAiClient | null>(null);

  const downloadLabel = formatBytes(assetManifest.totalBytes);
  const stats = getAiCategoryStats();
  const statsLabel = formatAiCategoryStats(stats);

  useEffect(() => {
    clientRef.current = client;
  }, [client]);

  useEffect(() => {
    if (!enabled || unsupportedReason) return;

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    void (async () => {
      setBusy(true);
      try {
        const mod = await import('@/lib/ai/client');
        if (cancelled) return;
        const next = mod.getOnDeviceAiClient();
        setClient(next);
        unsubscribe = next.subscribe(s => {
          if (!cancelled) setStatus(s);
        });
        await next.enable();
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setStatus({ state: 'error', message });
        setEnabled(false);
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [enabled, unsupportedReason]);

  async function handleToggle(next: boolean) {
    if (unsupportedReason) return;
    if (next) {
      setEnabled(true);
      return;
    }
    setBusy(true);
    try {
      const active = clientRef.current;
      if (active) {
        if (status.state === 'downloading' || status.state === 'loading') await active.cancel();
        else await active.remove();
      } else {
        setOnDeviceAiEnabled(false);
      }
      setEnabled(false);
      setStatus({ state: 'off' });
      setClient(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    try {
      await clientRef.current?.cancel();
      setEnabled(false);
      setStatus({ state: 'off' });
      setClient(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    try {
      if (clientRef.current) await clientRef.current.remove();
      else {
        await clearOnDeviceAiCaches();
        setOnDeviceAiEnabled(false);
      }
      setEnabled(false);
      setStatus({ state: 'off' });
      setClient(null);
    } finally {
      setBusy(false);
    }
  }

  const toggleOn = enabled && status.state !== 'unsupported' && status.state !== 'off';
  const showExplanation = enabled || status.state === 'downloading' || status.state === 'ready';

  return (
    <div id="driver-on-device-ai" className={cardCls}>
      <SectionHeader
        icon={Brain}
        title="On-device AI"
        description="Optional local model for smarter suggestions"
      />

      <div className="space-y-4">
        <button
          type="button"
          role="switch"
          aria-checked={toggleOn}
          disabled={busy || status.state === 'unsupported'}
          onClick={() => void handleToggle(!enabled)}
          className={cn(
            'flex items-center justify-between w-full min-h-11 px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer',
            'bg-app-muted border-app-border text-app-fg',
            'disabled:opacity-50 disabled:cursor-not-allowed'
          )}
        >
          <span>Use on-device AI</span>
          <span
            className={cn(
              'relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors',
              toggleOn || enabled ? 'bg-violet-600' : 'bg-app-border'
            )}
            aria-hidden
          >
            <span
              className={cn(
                'inline-block h-5 w-5 transform rounded-full bg-white transition-transform',
                toggleOn || enabled ? 'translate-x-6' : 'translate-x-1'
              )}
            />
          </span>
        </button>

        {status.state === 'unsupported' && (
          <p className="text-sm text-amber-500 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
            {status.message} The rest of FinVik keeps working as usual.
          </p>
        )}

        {showExplanation && status.state !== 'unsupported' && (
          <p className="text-sm text-[hsl(215,20%,55%)]">
            Runs a small local model on this device for better category hints. Your data never
            leaves the device. Download size: {downloadLabel}.
          </p>
        )}

        {status.state === 'downloading' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 text-sm text-app-fg">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
                Downloading model…
              </span>
              <span className="text-[hsl(215,20%,45%)] tabular-nums">
                {Math.round(status.progress)}%
                {status.total > 0
                  ? ` · ${formatBytes(status.loaded)} / ${formatBytes(status.total)}`
                  : ''}
              </span>
            </div>
            <div
              className="h-2 rounded-full bg-app-muted overflow-hidden"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(status.progress)}
            >
              <div
                className="h-full bg-gradient-to-r from-violet-600 to-cyan-600 transition-[width] duration-200"
                style={{ width: `${Math.min(100, Math.max(0, status.progress))}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => void handleCancel()}
              className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-app-border text-sm font-medium text-app-fg hover:bg-app-muted transition-colors"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
          </div>
        )}

        {status.state === 'loading' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 text-sm text-app-fg">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
                Preparing model…
              </span>
            </div>
            <div
              className="h-2 rounded-full bg-app-muted overflow-hidden"
              role="progressbar"
              aria-valuetext="Preparing model"
            >
              <div className="h-full w-1/3 bg-gradient-to-r from-violet-600 to-cyan-600 animate-pulse" />
            </div>
            <button
              type="button"
              onClick={() => void handleCancel()}
              className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-app-border text-sm font-medium text-app-fg hover:bg-app-muted transition-colors"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
          </div>
        )}

        {status.state === 'ready' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="inline-flex items-center gap-2 text-sm text-emerald-400 font-medium min-h-11">
              <Check className="w-4 h-4" />
              Ready
            </span>
            <button
              type="button"
              onClick={() => void handleRemove()}
              className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-red-500/30 text-sm font-medium text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Remove model
            </button>
          </div>
        )}

        {(status.state === 'ready' || stats.shown > 0) && (
          <p className="text-sm text-[hsl(215,20%,55%)]" data-testid="ai-category-stats">
            {statsLabel}
          </p>
        )}

        {status.state === 'error' && (
          <div className="space-y-3">
            <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              Couldn’t enable on-device AI: {status.message}. The app still works without it.
            </p>
            <button
              type="button"
              onClick={() => void handleToggle(true)}
              className="inline-flex items-center justify-center min-h-11 px-4 rounded-xl border border-app-border text-sm font-medium text-app-fg hover:bg-app-muted transition-colors"
            >
              Try again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
