import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImageIcon, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { runReceiptOcr } from '@/lib/smart-entry/ocrReceipt';
import type { ParsedReceipt } from '@/lib/smart-entry/parseReceipt';

interface Props {
  onResult: (parsed: ParsedReceipt) => void;
  onClose: () => void;
  error?: string | null;
}

export function ScanReceiptPanel({ onResult, onClose, error }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const resetScan = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (!mountedRef.current) return;
    setScanning(false);
    setProgress(0);
    setStatus('');
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLocalError('Please choose a photo of the receipt.');
      return;
    }

    abortRef.current?.abort();

    setLocalError(null);
    setScanning(true);
    setProgress(0);
    setStatus('Preparing image…');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const { parsed } = await runReceiptOcr(file, {
        signal: controller.signal,
        onProgress: p => {
          if (!mountedRef.current || controller.signal.aborted) return;
          setStatus(p.status.replace(/_/g, ' '));
          setProgress(Math.round(p.progress * 100));
        },
      });

      if (!mountedRef.current || controller.signal.aborted) return;

      if (parsed.amount == null) {
        setLocalError(parsed.message ?? 'Could not read a total from this receipt.');
        setScanning(false);
        return;
      }

      onResult(parsed);
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        setLocalError(null);
        setScanning(false);
        setProgress(0);
        setStatus('');
      } else {
        setLocalError('OCR failed. Try another photo with clearer lighting.');
        setScanning(false);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  return (
    <div className="space-y-3 animate-fade-in">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-[hsl(215,20%,45%)]">Scan receipt photo</h3>
        <button
          type="button"
          onClick={() => {
            resetScan();
            onClose();
          }}
          className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg bg-app-muted border border-app-border text-app-fg hover:opacity-80"
          aria-label="Close scan receipt"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-[hsl(215,20%,45%)] leading-relaxed">
        Take a photo or pick from your gallery. OCR runs on this device — the image is never uploaded
        or stored.
      </p>

      {scanning ? (
        <div className="space-y-3 p-4 rounded-xl border border-violet-500/25 bg-violet-500/5">
          <div className="flex items-center gap-2 text-sm text-app-fg">
            <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
            <span className="capitalize">{status || 'Scanning…'}</span>
            <span className="ml-auto text-xs text-[hsl(215,20%,45%)]">{progress}%</span>
          </div>
          <div className="w-full bg-app-muted h-1.5 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-violet-600 to-cyan-500 transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
          <button
            type="button"
            onClick={resetScan}
            className="w-full min-h-11 rounded-xl border border-app-border text-sm font-semibold text-app-fg hover:bg-app-muted transition-colors"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="w-full min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold bg-app-muted border border-app-border text-app-fg hover:border-violet-500/50 transition-all"
          >
            <Camera className="w-4 h-4 text-violet-400" />
            Take photo
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="w-full min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold bg-app-muted border border-app-border text-app-fg hover:border-violet-500/50 transition-all"
          >
            <ImageIcon className="w-4 h-4 text-violet-400" />
            Choose from gallery
          </button>
        </div>
      )}

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void handleFile(file);
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void handleFile(file);
        }}
      />

      {(localError || error) && (
        <p className={cn('text-amber-400/90 text-xs leading-relaxed')}>{error ?? localError}</p>
      )}
    </div>
  );
}
