import React, { useState } from 'react';
import { ClipboardPaste, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  onSubmit: (text: string) => void;
  onClose: () => void;
  error?: string | null;
}

export function PasteSmsPanel({ onSubmit, onClose, error }: Props) {
  const [text, setText] = useState('');
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const handleReadClipboard = async () => {
    setClipboardError(null);
    setReading(true);
    try {
      if (!navigator.clipboard?.readText) {
        setClipboardError('Clipboard access is not available. Paste into the box below.');
        return;
      }
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        setClipboardError('Clipboard is empty. Copy an SMS first, or paste below.');
        return;
      }
      setText(clip);
    } catch {
      setClipboardError('Could not read clipboard. Paste the SMS into the box below.');
    } finally {
      setReading(false);
    }
  };

  const handleParse = () => {
    if (!text.trim()) {
      setClipboardError('Paste an SMS first.');
      return;
    }
    onSubmit(text.trim());
  };

  return (
    <div className="space-y-3 animate-fade-in">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-[hsl(215,20%,45%)]">Paste bank / UPI / card SMS</h3>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg bg-app-muted border border-app-border text-app-fg hover:opacity-80"
          aria-label="Close paste SMS"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-[hsl(215,20%,45%)] leading-relaxed">
        Paste only — nothing is sent to a server. Debit, UPI payment, and card purchase alerts work.
        Credits, OTPs, promos, and balance updates are skipped.
      </p>

      <button
        type="button"
        onClick={handleReadClipboard}
        disabled={reading}
        className="w-full min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold bg-app-muted border border-app-border text-app-fg hover:border-violet-500/50 transition-all"
      >
        <ClipboardPaste className="w-4 h-4" />
        {reading ? 'Reading…' : 'Read from clipboard'}
      </button>

      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        rows={5}
        placeholder="Or paste the SMS here…"
        className="w-full min-h-[120px] bg-app-muted border border-app-border rounded-xl px-3 py-2.5 text-sm text-app-fg focus:outline-none focus:ring-2 focus:ring-violet-500/50 placeholder:text-[hsl(215,20%,35%)] resize-y"
      />

      {(clipboardError || error) && (
        <p className="text-amber-400/90 text-xs leading-relaxed">{error ?? clipboardError}</p>
      )}

      <button
        type="button"
        onClick={handleParse}
        className={cn(
          'w-full min-h-11 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm transition-all',
          'bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white'
        )}
      >
        Prefill expense
      </button>
    </div>
  );
}
