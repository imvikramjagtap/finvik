import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, RefreshCw, SendHorizontal, Square } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/utils';
import { formatBytes } from '@/lib/ai/format';
import { ASK_DOWNLOAD_BYTES } from '@/lib/ask/paths';
import { getAskFinvikEnabled } from '@/lib/ask/preference';
import { buildAskMessages, groundAnswer, SUGGESTED_QUESTIONS } from '@/lib/ask/prompt';
import { buildExpenseSummary } from '@/lib/ask/summary';
import { maskChatContent } from '@/lib/ask/mask';
import {
  ASK_DEVICE_LOST_MESSAGE,
  formatAskFailureMessage,
  isDeviceLostOrDisposedError,
} from '@/lib/ask/recovery';
import type { AskStatus } from '@/lib/ask/types';
import type { AskFinvikClient } from '@/lib/ask/client';

type ChatTurn = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  streaming?: boolean;
  recoverable?: boolean;
};

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function AskPage() {
  const { expenses, categories, privateMode } = useAppStore();
  const { format } = useMoney();
  const [enabled] = useState(() => getAskFinvikEnabled());
  const [status, setStatus] = useState<AskStatus>({ state: 'off' });
  const [client, setClient] = useState<AskFinvikClient | null>(null);
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [reloading, setReloading] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const clientRef = useRef<AskFinvikClient | null>(null);
  const mountedRef = useRef(true);
  const askTokenRef = useRef(0);

  useEffect(() => {
    clientRef.current = client;
  }, [client]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    void (async () => {
      const mod = await import('@/lib/ask/client');
      if (cancelled) return;
      const next = mod.getAskFinvikClient();
      setClient(next);
      unsubscribe = next.subscribe(s => {
        if (!cancelled) setStatus(s);
      });
      if (next.getStatus().state === 'off') {
        await next.enable();
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
      askTokenRef.current += 1;
      clientRef.current?.stopGeneration();
    };
  }, [enabled]);

  useEffect(() => {
    const el = listRef.current;
    if (el && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [turns]);

  async function reloadModel() {
    if (!clientRef.current || reloading) return;
    setReloading(true);
    try {
      await clientRef.current.recoverEngine();
      setTurns(prev =>
        prev.map(t => (t.recoverable ? { ...t, recoverable: false } : t))
      );
    } catch (err) {
      const message = formatAskFailureMessage(err);
      setStatus({ state: 'error', message });
    } finally {
      if (mountedRef.current) setReloading(false);
    }
  }

  async function ask(question: string) {
    const trimmed = question.trim();
    if (!trimmed || busy || privateMode || !clientRef.current) return;
    if (
      status.state !== 'ready' &&
      status.state !== 'error' &&
      status.state !== 'loading'
    ) {
      return;
    }

    const requestToken = ++askTokenRef.current;
    const userTurn: ChatTurn = { id: newId(), role: 'user', content: trimmed };
    const assistantId = newId();
    setTurns(prev => [
      ...prev,
      userTurn,
      { id: assistantId, role: 'assistant', content: '', streaming: true },
    ]);
    setInput('');
    setBusy(true);

    const stillCurrent = () =>
      mountedRef.current && requestToken === askTokenRef.current;

    try {
      const summary = buildExpenseSummary(expenses, categories);
      const messages = buildAskMessages(summary, trimmed);
      let raw = '';
      for await (const delta of clientRef.current.chatStream(messages)) {
        if (!stillCurrent()) break;
        raw += delta;
        const grounded = groundAnswer(raw, summary).text;
        setTurns(prev =>
          prev.map(t => (t.id === assistantId ? { ...t, content: grounded } : t))
        );
      }
      if (!stillCurrent()) return;
      const finalText = groundAnswer(raw || 'I could not generate an answer from your data.', summary)
        .text;
      setTurns(prev =>
        prev.map(t =>
          t.id === assistantId ? { ...t, content: finalText, streaming: false } : t
        )
      );
    } catch (err) {
      if (!stillCurrent()) return;
      const message = formatAskFailureMessage(err);
      const recoverable =
        isDeviceLostOrDisposedError(err) || message === ASK_DEVICE_LOST_MESSAGE;
      setTurns(prev =>
        prev.map(t =>
          t.id === assistantId
            ? { ...t, content: message, streaming: false, recoverable }
            : t
        )
      );
    } finally {
      if (stillCurrent()) setBusy(false);
    }
  }

  function stop() {
    askTokenRef.current += 1;
    clientRef.current?.stopGeneration();
    setBusy(false);
    setTurns(prev =>
      prev.map(t => (t.streaming ? { ...t, streaming: false } : t))
    );
  }

  const showChat =
    enabled &&
    (status.state === 'ready' ||
      status.state === 'error' ||
      ((status.state === 'loading' || status.state === 'downloading') && turns.length > 0));

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] md:min-h-screen p-4 md:p-6 lg:p-8 pb-28 md:pb-8">
      <div className="animate-fade-in mb-4">
        <Link
          to="/settings"
          className="inline-flex items-center gap-2 min-h-11 text-sm text-[hsl(215,20%,55%)] hover:text-app-fg transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Settings
        </Link>
        <h1 className="text-2xl font-bold text-app-fg mt-2">Ask finvik</h1>
        <p className="text-[hsl(215,20%,45%)] text-sm mt-0.5">
          Answers from your local spending summary. Answers can be wrong — check the numbers.
        </p>
      </div>

      {!enabled && (
        <div className="rounded-2xl border border-app-border bg-app-card p-5 space-y-3">
          <p className="text-sm text-app-fg">
            Ask finvik is off. Enable it in Settings to download the on-device chat model (
            {formatBytes(ASK_DOWNLOAD_BYTES)}).
          </p>
          <Link
            to="/settings"
            className="inline-flex items-center justify-center min-h-11 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-medium text-white"
          >
            Go to Settings
          </Link>
        </div>
      )}

      {enabled && status.state === 'unsupported' && (
        <p className="text-sm text-amber-500 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
          {status.message}
        </p>
      )}

      {enabled && (status.state === 'downloading' || status.state === 'loading') && turns.length === 0 && (
        <div className="rounded-2xl border border-app-border bg-app-card p-5 space-y-3">
          <p className="text-sm text-app-fg inline-flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
            {status.state === 'loading' ? 'Loading model…' : 'Downloading model…'}
          </p>
          {status.state === 'downloading' && (
            <p className="text-sm text-[hsl(215,20%,45%)] tabular-nums">
              {Math.round(status.progress)}% · {formatBytes(status.loaded)} /{' '}
              {formatBytes(status.total)}
            </p>
          )}
        </div>
      )}

      {enabled && status.state === 'error' && (
        <div className="mb-3 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 space-y-2">
          <p className="text-sm text-amber-500">{status.message}</p>
          <button
            type="button"
            disabled={reloading || busy}
            onClick={() => void reloadModel()}
            className="inline-flex items-center gap-2 min-h-11 px-3 rounded-xl border border-amber-500/30 text-sm text-amber-600 hover:bg-amber-500/10 disabled:opacity-50"
          >
            {reloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            Retry / Reload model
          </button>
        </div>
      )}

      {showChat && (
        <>
          {(status.state === 'loading' || status.state === 'downloading') && turns.length > 0 && (
            <p className="mb-3 text-sm text-[hsl(215,20%,45%)] inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
              Reloading model from cache…
            </p>
          )}

          {privateMode && (
            <p className="mb-3 text-sm text-amber-500 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              Private mode is on — chat is paused so amounts stay hidden ({format(1234)}). Turn it
              off to ask questions.
            </p>
          )}

          <div
            ref={listRef}
            role="log"
            aria-live="polite"
            className="flex-1 overflow-y-auto space-y-3 mb-4 rounded-2xl border border-app-border bg-app-card p-4 min-h-[40vh]"
          >
            {turns.length === 0 && status.state === 'ready' && (
              <p className="text-sm text-[hsl(215,20%,45%)]">
                Ask about this month’s spending, categories, or top merchants. Suggested questions
                below.
              </p>
            )}
            {turns.map(turn => (
              <div key={turn.id} className="space-y-2">
                <div
                  data-testid={turn.role === 'assistant' ? 'ask-assistant-turn' : 'ask-user-turn'}
                  className={cn(
                    'max-w-[90%] rounded-2xl px-3 py-2.5 text-sm whitespace-pre-wrap',
                    turn.role === 'user'
                      ? 'ml-auto bg-violet-600 text-white'
                      : 'mr-auto bg-app-muted text-app-fg border border-app-border'
                  )}
                >
                  {maskChatContent(turn.content, privateMode) || (turn.streaming ? '…' : '')}
                </div>
                {turn.recoverable && turn.role === 'assistant' && (
                  <button
                    type="button"
                    disabled={reloading || busy || privateMode}
                    onClick={() => void reloadModel()}
                    className="inline-flex items-center gap-2 min-h-11 px-3 rounded-xl border border-app-border text-sm text-app-fg hover:bg-app-muted disabled:opacity-50"
                  >
                    {reloading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    Retry / Reload model
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 mb-3">
            {SUGGESTED_QUESTIONS.map(q => (
              <button
                key={q}
                type="button"
                disabled={busy || privateMode || reloading || status.state === 'loading'}
                onClick={() => void ask(q)}
                className="min-h-11 px-3 rounded-xl border border-app-border text-sm text-app-fg hover:bg-app-muted disabled:opacity-50 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            className="flex gap-2 items-end"
            onSubmit={e => {
              e.preventDefault();
              void ask(input);
            }}
          >
            <label className="flex-1">
              <span className="sr-only">Question</span>
              <textarea
                value={input}
                onChange={e => setInput(e.target.value)}
                rows={2}
                disabled={busy || privateMode || reloading}
                placeholder={privateMode ? 'Turn off private mode to ask…' : 'Ask about your spending…'}
                className="w-full min-h-11 bg-app-muted border border-app-border rounded-xl px-3 py-2.5 text-sm text-app-fg focus:outline-none focus:ring-2 focus:ring-violet-500/50 disabled:opacity-50"
              />
            </label>
            {busy ? (
              <button
                type="button"
                onClick={stop}
                className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl border border-app-border text-app-fg hover:bg-app-muted"
                aria-label="Stop generation"
              >
                <Square className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || privateMode || reloading}
                className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50"
                aria-label="Send"
              >
                <SendHorizontal className="w-4 h-4" />
              </button>
            )}
          </form>
        </>
      )}
    </div>
  );
}
