import { useEffect, useMemo, useRef, useState } from 'react';
import { FileJson, Loader2, Upload, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/utils';
import { getOnDeviceAiEnabled } from '@/lib/ai/preference';
import { getAiUnsupportedReason } from '@/lib/ai/support';
import {
  buildImportPreview,
  parseFinvikImport,
  previewRowsToExpenseDrafts,
  rowsMissingCategory,
  summarizeImport,
  type ImportSummary,
  type PreviewRow,
  type RowIssue,
} from '@/lib/transaction-import';

type Stage = 'input' | 'preview' | 'done';

function matchSourceLabel(source: string): string {
  switch (source) {
    case 'exact':
      return 'exact name';
    case 'alias':
      return 'alias';
    case 'partial':
      return 'partial match';
    case 'smart':
      return 'smart suggestion';
    case 'fallback':
      return 'fallback';
    case 'default':
      return 'default';
    default:
      return 'unmatched';
  }
}

function dispositionBadge(row: PreviewRow): { text: string; className: string } {
  switch (row.disposition) {
    case 'add':
      return { text: 'Add', className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' };
    case 'skip_duplicate_id':
      return { text: 'Duplicate id', className: 'bg-amber-500/10 text-amber-400 border-amber-500/20' };
    case 'skip_likely_duplicate':
      return { text: 'Likely duplicate', className: 'bg-amber-500/10 text-amber-400 border-amber-500/20' };
    case 'skip_income':
      return { text: 'Income skipped', className: 'bg-sky-500/10 text-sky-400 border-sky-500/20' };
    default:
      return { text: 'Skipped', className: 'bg-app-muted text-[hsl(215,20%,45%)] border-app-border' };
  }
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function ImportTransactionsDialog({ open, onClose }: Props) {
  if (!open) return null;
  return <ImportTransactionsDialogBody onClose={onClose} />;
}

function ImportTransactionsDialogBody({ onClose }: { onClose: () => void }) {
  const { expenses, categories, paymentModes, addExpenses } = useAppStore();
  const { format } = useMoney();

  const [stage, setStage] = useState<Stage>('input');
  const [pasteText, setPasteText] = useState('');
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [rowIssues, setRowIssues] = useState<RowIssue[]>([]);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string | undefined>();
  const [building, setBuilding] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const counts = useMemo(() => {
    const willAdd = rows.filter(r => r.include).length;
    const skipped = rows.length - willAdd;
    const missingCategory = rowsMissingCategory(rows).length;
    return { willAdd, skipped, missingCategory };
  }, [rows]);

  async function processJsonText(text: string) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const parsed = parseFinvikImport(text);
    setFileErrors(parsed.fileErrors);
    setRowIssues(parsed.rowIssues);
    setSourceLabel(parsed.file?.source);

    if (!parsed.ok || parsed.validTransactions.length === 0) {
      setRows([]);
      setStage('input');
      return;
    }

    setBuilding(true);
    setStage('preview');
    try {
      const aiReady =
        getOnDeviceAiEnabled() &&
        !getAiUnsupportedReason() &&
        (await (async () => {
          try {
            const { getOnDeviceAiClient } = await import('@/lib/ai/client');
            return getOnDeviceAiClient().getStatus().state === 'ready';
          } catch {
            return false;
          }
        })());

      const preview = await buildImportPreview(parsed.validTransactions, {
        expenses,
        categories,
        paymentModes,
        rowIssues: parsed.rowIssues,
        aiReady,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setRows(preview);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setFileErrors(['Could not build the import preview. Please try again.']);
      setStage('input');
    } finally {
      if (!controller.signal.aborted) setBuilding(false);
    }
  }

  function handleFile(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      void processJsonText(String(reader.result ?? ''));
    };
    reader.onerror = () => {
      setFileErrors(['Could not read that file. Try pasting the JSON instead.']);
    };
    reader.readAsText(file);
  }

  function updateRow(index: number, patch: Partial<PreviewRow>) {
    setRows(prev => prev.map(row => (row.index === index ? { ...row, ...patch } : row)));
  }

  function handleConfirm() {
    const drafts = previewRowsToExpenseDrafts(rows);
    addExpenses(drafts);
    setSummary(summarizeImport(rows, drafts.length));
    setStage('done');
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-app-card border border-app-border rounded-t-2xl sm:rounded-2xl w-full max-w-3xl max-h-[92vh] shadow-2xl flex flex-col animate-slide-in">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-app-border">
          <div>
            <h2 className="text-lg font-bold text-app-fg">Import transactions</h2>
            <p className="text-xs text-[hsl(215,20%,45%)] mt-1">
              Merge expense rows from a finvikImport JSON file. Existing data is never replaced.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[hsl(215,20%,45%)] hover:text-app-fg hover:bg-app-muted transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {stage === 'input' && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-2 min-h-[120px] rounded-xl border border-dashed border-violet-500/40 text-violet-400 hover:bg-violet-500/10 transition-colors px-4 py-6"
                >
                  <Upload className="w-5 h-5" />
                  <span className="text-sm font-medium">Pick a .json file</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={e => {
                    handleFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <div className="rounded-xl border border-app-border bg-app-muted/40 p-3 flex flex-col gap-2">
                  <label className="text-xs font-medium text-[hsl(215,20%,45%)] flex items-center gap-2">
                    <FileJson className="w-3.5 h-3.5" />
                    Or paste JSON
                  </label>
                  <textarea
                    value={pasteText}
                    onChange={e => setPasteText(e.target.value)}
                    placeholder='{"finvikImport":1,"transactions":[...]}'
                    className="w-full min-h-[88px] flex-1 bg-app-card border border-app-border rounded-lg px-3 py-2 text-xs text-app-fg font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/50 placeholder:text-[hsl(215,20%,30%)]"
                  />
                  <button
                    type="button"
                    disabled={!pasteText.trim()}
                    onClick={() => void processJsonText(pasteText)}
                    className="self-end px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-semibold transition-colors"
                  >
                    Preview paste
                  </button>
                </div>
              </div>

              {fileErrors.length > 0 && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 space-y-1">
                  {fileErrors.map(err => (
                    <p key={err} className="text-sm text-red-400">
                      {err}
                    </p>
                  ))}
                </div>
              )}

              {rowIssues.filter(i => i.severity === 'error').length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 space-y-1">
                  <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">Row problems</p>
                  {rowIssues
                    .filter(i => i.severity === 'error')
                    .slice(0, 8)
                    .map(issue => (
                      <p key={`${issue.index}-${issue.message}`} className="text-xs text-amber-300">
                        {issue.message}
                      </p>
                    ))}
                </div>
              )}
            </>
          )}

          {stage === 'preview' && (
            <>
              {building ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-[hsl(215,20%,45%)]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Matching categories…
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {sourceLabel && (
                      <span className="px-2 py-1 rounded-lg border border-app-border bg-app-muted text-[hsl(215,20%,65%)]">
                        Source: {sourceLabel}
                      </span>
                    )}
                    <span className="px-2 py-1 rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
                      {counts.willAdd} to add
                    </span>
                    <span className="px-2 py-1 rounded-lg border border-app-border bg-app-muted text-[hsl(215,20%,65%)]">
                      {counts.skipped} skipped
                    </span>
                    {rowIssues.some(i => i.severity === 'error') && (
                      <span className="px-2 py-1 rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-400">
                        {rowIssues.filter(i => i.severity === 'error').length} invalid row
                        {rowIssues.filter(i => i.severity === 'error').length === 1 ? '' : 's'} ignored
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[hsl(215,20%,45%)]">
                    Income rows are skipped (finvik stores monthly income in Settings, not as individual entries).
                    Likely duplicates and non-INR rows default to skip — turn them on to keep.
                    Rows without a matched category need a pick before import.
                  </p>
                  {counts.missingCategory > 0 && (
                    <p className="text-xs text-amber-400">
                      {counts.missingCategory} included row
                      {counts.missingCategory === 1 ? '' : 's'} still need a category.
                    </p>
                  )}

                  <div className="space-y-3">
                    {rows.map(row => {
                      const badge = dispositionBadge(row);
                      const canToggle =
                        row.disposition === 'add' || row.disposition === 'skip_likely_duplicate';
                      return (
                        <div
                          key={row.index}
                          className="rounded-xl border border-app-border bg-app-muted/30 p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={cn(
                                    'text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded border',
                                    badge.className
                                  )}
                                >
                                  {badge.text}
                                </span>
                                <span className="text-sm font-medium text-app-fg truncate">
                                  {row.transaction.merchant || row.transaction.note || 'Untitled'}
                                </span>
                              </div>
                              <p className="text-xs text-[hsl(215,20%,45%)] mt-1">
                                {row.transaction.date} · {format(row.transaction.amount)}
                                {row.transaction.type === 'income' ? ' · income' : ''}
                                {' · '}
                                <span className="font-mono">{row.transaction.id}</span>
                              </p>
                            </div>
                            {canToggle && (
                              <label className="flex items-center gap-2 text-xs text-app-fg cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={row.include}
                                  onChange={e => updateRow(row.index, { include: e.target.checked })}
                                  className="rounded border-app-border"
                                />
                                Include
                              </label>
                            )}
                          </div>

                          {(row.disposition === 'add' ||
                            row.disposition === 'skip_likely_duplicate') && (
                            <div className="grid sm:grid-cols-2 gap-2">
                              <label className="text-xs space-y-1">
                                <span className="text-[hsl(215,20%,45%)]">
                                  Category
                                  {row.transaction.category
                                    ? ` ← "${row.transaction.category}" (${matchSourceLabel(row.categoryMatchSource)})`
                                    : ` (${matchSourceLabel(row.categoryMatchSource)})`}
                                </span>
                                <select
                                  value={row.categoryId ?? ''}
                                  onChange={e => {
                                    const nextId = e.target.value || null;
                                    const nextName =
                                      categories.find(c => c.id === nextId)?.name ?? '(pick a category)';
                                    updateRow(row.index, {
                                      categoryId: nextId,
                                      categoryMatchLabel: nextName,
                                      categoryMatchSource: nextId ? 'exact' : 'none',
                                      issues: row.issues.filter(
                                        msg => msg !== 'Pick a category before importing this row.'
                                      ).concat(
                                        nextId ? [] : ['Pick a category before importing this row.']
                                      ),
                                    });
                                  }}
                                  className={cn(
                                    'w-full bg-app-card border rounded-lg px-2 py-2 text-sm text-app-fg focus:outline-none focus:ring-2 focus:ring-violet-500/50',
                                    row.include && !row.categoryId
                                      ? 'border-amber-500/50'
                                      : 'border-app-border'
                                  )}
                                >
                                  <option value="">Select category…</option>
                                  {categories.map(cat => (
                                    <option key={cat.id} value={cat.id}>
                                      {cat.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="text-xs space-y-1">
                                <span className="text-[hsl(215,20%,45%)]">
                                  Payment
                                  {row.transaction.paymentMethod
                                    ? ` ← "${row.transaction.paymentMethod}" (${matchSourceLabel(row.paymentMatchSource)})`
                                    : ` (${matchSourceLabel(row.paymentMatchSource)})`}
                                </span>
                                <select
                                  value={row.paymentModeId ?? ''}
                                  onChange={e =>
                                    updateRow(row.index, {
                                      paymentModeId: e.target.value || null,
                                      paymentMatchLabel:
                                        paymentModes.find(p => p.id === e.target.value)?.name ?? '(none)',
                                      paymentMatchSource: 'exact',
                                    })
                                  }
                                  className="w-full bg-app-card border border-app-border rounded-lg px-2 py-2 text-sm text-app-fg focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                                >
                                  {paymentModes.map(pm => (
                                    <option key={pm.id} value={pm.id}>
                                      {pm.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                          )}

                          {(row.issues.length > 0 ||
                            row.currencyWarning ||
                            row.likelyDuplicateAmount != null) && (
                            <ul className="space-y-0.5">
                              {row.currencyWarning && (
                                <li className="text-[11px] text-amber-400">{row.currencyWarning}</li>
                              )}
                              {row.likelyDuplicateAmount != null && (
                                <li className="text-[11px] text-[hsl(215,20%,45%)]">
                                  Existing amount {format(row.likelyDuplicateAmount)}
                                  {row.likelyDuplicateLabel ? ` (${row.likelyDuplicateLabel})` : ''}
                                </li>
                              )}
                              {row.issues.map(issue => (
                                <li key={issue} className="text-[11px] text-[hsl(215,20%,45%)]">
                                  {issue}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {stage === 'done' && summary && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 space-y-2">
              <p className="text-sm font-semibold text-emerald-400">Import complete</p>
              <ul className="text-sm text-app-fg space-y-1">
                <li>{summary.added} added</li>
                {summary.skippedDuplicateId > 0 && (
                  <li>{summary.skippedDuplicateId} skipped (already imported)</li>
                )}
                {summary.skippedLikelyDuplicate > 0 && (
                  <li>{summary.skippedLikelyDuplicate} skipped (likely duplicates)</li>
                )}
                {summary.skippedIncome > 0 && <li>{summary.skippedIncome} income rows skipped</li>}
                {summary.skippedByUser > 0 && <li>{summary.skippedByUser} skipped by you</li>}
              </ul>
              <p className="text-xs text-[hsl(215,20%,45%)] pt-1">
                Dashboard, Insights, Weekly, and the heatmap will include the new expenses.
              </p>
            </div>
          )}
        </div>

        <div className="flex gap-3 p-5 border-t border-app-border">
          {stage === 'input' && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-11 py-2.5 rounded-xl border border-app-border text-sm font-semibold text-app-fg hover:bg-app-muted transition-colors"
            >
              Cancel
            </button>
          )}
          {stage === 'preview' && (
            <>
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setStage('input');
                  setRows([]);
                }}
                className="flex-1 min-h-11 py-2.5 rounded-xl border border-app-border text-sm font-semibold text-app-fg hover:bg-app-muted transition-colors"
              >
                Back
              </button>
              <button
                type="button"
                disabled={building || counts.willAdd === 0 || counts.missingCategory > 0}
                onClick={handleConfirm}
                className="flex-1 min-h-11 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-sm font-semibold transition-colors"
                title={
                  counts.missingCategory > 0
                    ? 'Pick a category for every included row before importing'
                    : undefined
                }
              >
                Import {counts.willAdd > 0 ? counts.willAdd : ''}
              </button>
            </>
          )}
          {stage === 'done' && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-11 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
