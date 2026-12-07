import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Plus, ArrowLeft, ArrowRight, Loader2, Calendar, FileText, CheckCircle2, ClipboardPaste, Camera } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { cn } from '@/lib/utils';
import { toLocalDateString, localDateDaysAgo } from '@/lib/date';
import { useMoney } from '@/hooks/useMoney';
import { parseTransactionSms, suggestCategory, suggestPaymentMode } from '@/lib/smart-entry';
import type { ParsedReceipt } from '@/lib/smart-entry';
import type { ExpenseSource } from '@/types';
import { PasteSmsPanel } from '@/components/smart-entry/PasteSmsPanel';
import { ScanReceiptPanel } from '@/components/smart-entry/ScanReceiptPanel';
import { AutoFilledBadge } from '@/components/smart-entry/AutoFilledBadge';
import { SuggestedBadge } from '@/components/smart-entry/SuggestedBadge';
import {
  applyAiCategoryPick,
  recordAiSuggestionOutcome,
  recordAiSuggestionShown,
  suggestSmartCategory,
  type SmartCategorySuggestion,
} from '@/lib/smart-category';
import { enrichReceiptMerchant, enrichSmsMerchant } from '@/lib/smart-merchant';
import { getOnDeviceAiEnabled } from '@/lib/ai/preference';

async function isOnDeviceAiReady(): Promise<boolean> {
  if (!getOnDeviceAiEnabled()) return false;
  try {
    const { getOnDeviceAiClient } = await import('@/lib/ai/client');
    return getOnDeviceAiClient().getStatus().state === 'ready';
  } catch {
    return false;
  }
}

type Step = 'AMOUNT' | 'DESCRIPTION' | 'CATEGORY' | 'PAYMENT_MODE' | 'DATE_NOTES';

const STEPS: Step[] = ['AMOUNT', 'DESCRIPTION', 'CATEGORY', 'PAYMENT_MODE', 'DATE_NOTES'];
const DEFAULT_SUGGESTIONS = ['Coffee', 'Groceries', 'Food Delivery', 'Uber/Ride', 'Rent/Bills', 'Shopping', 'Dining Out', 'Medicines'];

type AutoField = 'amount' | 'description' | 'category' | 'paymentMode' | 'date';
type SmartPanel = 'paste' | 'scan' | null;

export function QuickAddExpense() {
  const { addExpense, categories, paymentModes, expenses, quickAddOpen, closeQuickAdd } = useAppStore();
  const { format, privateMode } = useMoney();

  const [currentStep, setCurrentStep] = useState<Step>('AMOUNT');
  const [, setDirection] = useState<'next' | 'prev'>('next');

  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [selectedPaymentModeId, setSelectedPaymentModeId] = useState<string>('');
  const [date, setDate] = useState<string>(toLocalDateString());
  const [notes, setNotes] = useState<string>('');
  const [merchant, setMerchant] = useState<string>('');
  const [rawSms, setRawSms] = useState<string | undefined>(undefined);
  const [entrySource, setEntrySource] = useState<ExpenseSource>('manual');
  const [fromSmartEntry, setFromSmartEntry] = useState(false);
  const [autoFields, setAutoFields] = useState<Set<AutoField>>(new Set());

  const [smartPanel, setSmartPanel] = useState<SmartPanel>(null);
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [categorySuggestion, setCategorySuggestion] = useState<SmartCategorySuggestion | null>(null);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [merchantFromAi, setMerchantFromAi] = useState(false);
  const categoryTouchedRef = useRef(false);
  const descriptionTouchedRef = useRef(false);
  const selectedCategoryIdRef = useRef('');
  /** AI auto-picked category id; cleared when suggestion goes away. */
  const autoPickedCategoryIdRef = useRef<string | null>(null);
  /** AI suggestion was shown this draft; stats recorded only on save. */
  const aiPresentedRef = useRef(false);
  const categorySuggestReq = useRef(0);
  const categorySuggestAbort = useRef<AbortController | null>(null);
  const merchantEnrichReq = useRef(0);
  const merchantEnrichAbort = useRef<AbortController | null>(null);

  const recentDescriptions = useMemo(() => {
    const unique = new Set<string>();
    const list: string[] = [];
    for (const exp of expenses) {
      const desc = exp.description.trim();
      if (!unique.has(desc)) {
        unique.add(desc);
        list.push(desc);
      }
      if (list.length >= 4) break;
    }
    return list;
  }, [expenses]);

  const suggestions = useMemo(() => {
    const list = [...recentDescriptions];
    for (const item of DEFAULT_SUGGESTIONS) {
      if (!list.map(s => s.toLowerCase()).includes(item.toLowerCase()) && list.length < 8) {
        list.push(item);
      }
    }
    return list;
  }, [recentDescriptions]);

  const amountInputRef = useRef<HTMLInputElement>(null);
  const descInputRef = useRef<HTMLInputElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (smartPanel) return;
    if (currentStep === 'AMOUNT') {
      amountInputRef.current?.focus();
    } else if (currentStep === 'DESCRIPTION') {
      descInputRef.current?.focus();
    }
  }, [currentStep, smartPanel]);

  const suggestionQuery = (merchant.trim() || description.trim()).trim();

  useEffect(() => {
    categoryTouchedRef.current = categoryTouched;
  }, [categoryTouched]);

  useEffect(() => {
    selectedCategoryIdRef.current = selectedCategoryId;
  }, [selectedCategoryId]);

  useEffect(() => {
    return () => {
      merchantEnrichAbort.current?.abort();
      merchantEnrichReq.current += 1;
    };
  }, []);

  useEffect(() => {
    if (fromSmartEntry && currentStep === 'DATE_NOTES') return;
    merchantEnrichAbort.current?.abort();
    merchantEnrichReq.current += 1;
  }, [currentStep, fromSmartEntry, smartPanel]);

  useEffect(() => {
    // AI path only. Keyword/history stay sync via suggestCategory (applySmartDraft / AI-off).
    if (smartPanel) return;
    if (!getOnDeviceAiEnabled()) return;
    if (currentStep !== 'CATEGORY' && !(fromSmartEntry && currentStep === 'DATE_NOTES')) {
      return;
    }

    const reqId = ++categorySuggestReq.current;
    categorySuggestAbort.current?.abort();
    const abort = new AbortController();
    categorySuggestAbort.current = abort;

    let timeoutId: number | undefined;
    let cancelled = false;

    const applyPick = (result: SmartCategorySuggestion | null) => {
      const resolved = applyAiCategoryPick(
        {
          selectedCategoryId: selectedCategoryIdRef.current,
          suggestion: null,
          autoPickedCategoryId: autoPickedCategoryIdRef.current,
          categoryTouched: categoryTouchedRef.current,
        },
        result
      );
      autoPickedCategoryIdRef.current = resolved.autoPickedCategoryId;
      selectedCategoryIdRef.current = resolved.selectedCategoryId;
      setSelectedCategoryId(resolved.selectedCategoryId);
      setCategorySuggestion(resolved.suggestion);
      if (resolved.suggestion?.fromAi) {
        aiPresentedRef.current = true;
        if (fromSmartEntry && !categoryTouchedRef.current) {
          setAutoFields(fields => new Set([...fields, 'category']));
        }
      }
    };

    void (async () => {
      const aiReady = await isOnDeviceAiReady();
      if (!aiReady || cancelled || abort.signal.aborted || categorySuggestReq.current !== reqId) {
        return;
      }

      timeoutId = window.setTimeout(() => {
        void (async () => {
          if (!suggestionQuery) {
            if (categorySuggestReq.current !== reqId) return;
            applyPick(null);
            return;
          }

          try {
            const result = await suggestSmartCategory(suggestionQuery, categories, expenses, {
              aiReady: true,
              signal: abort.signal,
            });
            if (abort.signal.aborted || categorySuggestReq.current !== reqId) return;
            applyPick(result.fromAi && result.categoryId ? result : null);
          } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') return;
            if (categorySuggestReq.current !== reqId) return;
          }
        })();
      }, 320);
    })();

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      categorySuggestReq.current += 1;
      abort.abort();
    };
  }, [suggestionQuery, categories, expenses, currentStep, smartPanel, fromSmartEntry]);

  const stepIndex = STEPS.indexOf(currentStep);
  const progressPercent = ((stepIndex + 1) / STEPS.length) * 100;

  const validateStep = (step: Step): boolean => {
    setErrorMsg(null);
    if (step === 'AMOUNT') {
      const num = Number(amount);
      if (!amount || isNaN(num) || num <= 0) {
        setErrorMsg('Please enter a valid amount greater than 0');
        return false;
      }
    }
    if (step === 'DESCRIPTION') {
      if (!description.trim()) {
        setErrorMsg('Please enter a description');
        return false;
      }
    }
    if (step === 'CATEGORY') {
      if (!selectedCategoryId) {
        setErrorMsg('Please select a category');
        return false;
      }
    }
    if (step === 'PAYMENT_MODE') {
      if (!selectedPaymentModeId) {
        setErrorMsg('Please select a payment mode');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(currentStep)) return;
    if (currentStep === 'CATEGORY') {
      setCategoryTouched(true);
      categoryTouchedRef.current = true;
    }
    const nextIdx = stepIndex + 1;
    if (nextIdx < STEPS.length) {
      setDirection('next');
      setCurrentStep(STEPS[nextIdx]);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (smartPanel) {
      setSmartPanel(null);
      setPasteError(null);
      setScanError(null);
      return;
    }
    const prevIdx = stepIndex - 1;
    if (prevIdx >= 0) {
      setDirection('prev');
      setCurrentStep(STEPS[prevIdx]);
    }
  };

  const handleReset = () => {
    setCurrentStep('AMOUNT');
    setAmount('');
    setDescription('');
    setSelectedCategoryId('');
    setSelectedPaymentModeId('');
    setDate(toLocalDateString());
    setNotes('');
    setMerchant('');
    setRawSms(undefined);
    setEntrySource('manual');
    setFromSmartEntry(false);
    setAutoFields(new Set());
    setSmartPanel(null);
    setPasteError(null);
    setScanError(null);
    setErrorMsg(null);
    setCategorySuggestion(null);
    setCategoryTouched(false);
    setMerchantFromAi(false);
    categoryTouchedRef.current = false;
    descriptionTouchedRef.current = false;
    autoPickedCategoryIdRef.current = null;
    aiPresentedRef.current = false;
    categorySuggestAbort.current?.abort();
    categorySuggestReq.current += 1;
    merchantEnrichAbort.current?.abort();
    merchantEnrichReq.current += 1;
  };

  const markAuto = (fields: AutoField[]) => {
    setAutoFields(new Set(fields));
  };

  const clearAuto = (field: AutoField) => {
    setAutoFields(prev => {
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  };

  const applyAiMerchant = (resolved: string) => {
    // Stale enrichment must not override a description the user already edited.
    if (descriptionTouchedRef.current) return;

    setMerchant(resolved);
    setMerchantFromAi(true);
    setDescription(resolved);
    setAutoFields(fields => new Set([...fields, 'description']));

    if (!categoryTouchedRef.current) {
      const cat = suggestCategory(resolved, categories, expenses);
      if (cat.categoryId) {
        setSelectedCategoryId(cat.categoryId);
        selectedCategoryIdRef.current = cat.categoryId;
        setAutoFields(fields => new Set([...fields, 'category']));
      }
    }
  };

  const scheduleSmsMerchantEnrichment = (parsed: ReturnType<typeof parseTransactionSms>) => {
    if (!getOnDeviceAiEnabled()) return;

    const reqId = ++merchantEnrichReq.current;
    merchantEnrichAbort.current?.abort();
    const abort = new AbortController();
    merchantEnrichAbort.current = abort;

    void (async () => {
      const aiReady = await isOnDeviceAiReady();
      if (!aiReady || abort.signal.aborted || merchantEnrichReq.current !== reqId) return;

      try {
        const enriched = await enrichSmsMerchant(parsed, {
          aiReady: true,
          expenses,
          signal: abort.signal,
        });
        if (abort.signal.aborted || merchantEnrichReq.current !== reqId) return;
        if (!enriched.merchantFromAi || !enriched.merchant) return;
        // Amount stays rule-only.
        if (enriched.amount !== parsed.amount) return;
        applyAiMerchant(enriched.merchant);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    })();
  };

  const scheduleReceiptMerchantEnrichment = (parsed: ParsedReceipt) => {
    if (!getOnDeviceAiEnabled()) return;

    const reqId = ++merchantEnrichReq.current;
    merchantEnrichAbort.current?.abort();
    const abort = new AbortController();
    merchantEnrichAbort.current = abort;

    void (async () => {
      const aiReady = await isOnDeviceAiReady();
      if (!aiReady || abort.signal.aborted || merchantEnrichReq.current !== reqId) return;

      try {
        const enriched = await enrichReceiptMerchant(parsed, {
          aiReady: true,
          expenses,
          signal: abort.signal,
        });
        if (abort.signal.aborted || merchantEnrichReq.current !== reqId) return;
        if (!enriched.merchantFromAi || !enriched.merchant) return;
        if (enriched.amount !== parsed.amount) return;
        applyAiMerchant(enriched.merchant);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    })();
  };

  const applySmartDraft = (draft: {
    amount: number;
    merchant: string | null;
    date: string | null;
    paymentMode: Parameters<typeof suggestPaymentMode>[0];
    rawSms?: string;
    source: Exclude<ExpenseSource, 'manual'>;
  }) => {
    const auto: AutoField[] = ['amount'];
    setAmount(String(draft.amount));

    const desc = draft.merchant?.trim() || '';
    setDescription(desc);
    setMerchant(draft.merchant ?? '');
    setMerchantFromAi(false);
    descriptionTouchedRef.current = false;
    if (desc) auto.push('description');

    if (draft.date) {
      setDate(draft.date);
      auto.push('date');
    }

    setCategoryTouched(false);
    categoryTouchedRef.current = false;
    setCategorySuggestion(null);
    autoPickedCategoryIdRef.current = null;
    aiPresentedRef.current = false;

    const cat = suggestCategory(draft.merchant, categories, expenses);
    if (cat.categoryId) {
      setSelectedCategoryId(cat.categoryId);
      auto.push('category');
    } else {
      setSelectedCategoryId('');
    }

    const pmId = suggestPaymentMode(draft.paymentMode, paymentModes);
    if (pmId) {
      setSelectedPaymentModeId(pmId);
      auto.push('paymentMode');
    } else {
      setSelectedPaymentModeId('');
    }

    setRawSms(draft.source === 'sms' ? draft.rawSms : undefined);
    setEntrySource(draft.source);
    setFromSmartEntry(true);
    markAuto(auto);
    setSmartPanel(null);
    setPasteError(null);
    setScanError(null);
    setDirection('next');
    setCurrentStep('DATE_NOTES');
    setErrorMsg(null);
  };

  const handlePasteSms = (text: string) => {
    setPasteError(null);
    const parsed = parseTransactionSms(text, new Date());

    if (parsed.kind === 'credit') {
      setPasteError(parsed.message ?? 'Looks like money received; finvik only tracks expenses.');
      return;
    }

    if (parsed.kind === 'unknown' || parsed.amount == null) {
      setPasteError(
        parsed.message ??
          'Could not recognise that as an expense SMS. Try a debit, UPI payment, or card purchase alert.'
      );
      return;
    }

    applySmartDraft({
      amount: parsed.amount,
      merchant: parsed.merchant,
      date: parsed.date,
      paymentMode: parsed.paymentMode,
      rawSms: parsed.raw,
      source: 'sms',
    });
    scheduleSmsMerchantEnrichment(parsed);
  };

  const handleReceiptResult = (parsed: ParsedReceipt) => {
    setScanError(null);
    if (parsed.amount == null) {
      setScanError(parsed.message ?? 'Could not read a total from this receipt.');
      return;
    }

    applySmartDraft({
      amount: parsed.amount,
      merchant: parsed.merchant,
      date: parsed.date,
      paymentMode: parsed.paymentMode,
      source: 'receipt',
    });
    scheduleReceiptMerchantEnrichment(parsed);
  };

  const handleSave = async () => {
    if (
      !validateStep('AMOUNT') ||
      !validateStep('DESCRIPTION') ||
      !validateStep('CATEGORY') ||
      !validateStep('PAYMENT_MODE')
    ) {
      if (!selectedCategoryId) {
        setErrorMsg('Please select a category before saving');
        return;
      }
      if (!selectedPaymentModeId) {
        setErrorMsg('Please select a payment mode before saving');
        return;
      }
      return;
    }

    setIsSaving(true);
    try {
      if (aiPresentedRef.current && categorySuggestion?.fromAi && categorySuggestion.categoryId) {
        recordAiSuggestionShown();
        recordAiSuggestionOutcome(selectedCategoryId === categorySuggestion.categoryId);
      }

      addExpense({
        date,
        amount: Number(amount),
        description: description.trim(),
        categoryId: selectedCategoryId,
        paymentModeId: selectedPaymentModeId,
        notes: notes.trim() || undefined,
        merchant: merchant.trim() || undefined,
        source: fromSmartEntry ? entrySource : 'manual',
        rawSms: entrySource === 'sms' ? rawSms : undefined,
      });

      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        handleReset();
        if (quickAddOpen) closeQuickAdd();
      }, 1200);
    } catch {
      setErrorMsg('Failed to save expense');
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (currentStep === 'DATE_NOTES') {
        handleSave();
      } else {
        handleNext();
      }
    }
  };

  const selectedCategoryName = categories.find(c => c.id === selectedCategoryId)?.name;
  const selectedPaymentName = paymentModes.find(p => p.id === selectedPaymentModeId)?.name;
  const showSmartReview = fromSmartEntry && currentStep === 'DATE_NOTES';
  const reviewLabel =
    entrySource === 'receipt' ? 'Review receipt draft' : entrySource === 'sms' ? 'Review SMS draft' : 'Review draft';

  return (
    <div id="driver-add-expense" className="rounded-2xl border border-app-border bg-app-card p-6 shadow-xl relative overflow-hidden transition-all duration-300">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          {currentStep !== 'AMOUNT' || smartPanel ? (
            <button
              onClick={handleBack}
              className="min-h-11 min-w-11 p-1.5 rounded-lg bg-app-muted border border-app-border text-app-fg hover:opacity-80 transition-colors inline-flex items-center justify-center"
              title="Go back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-8 h-8 rounded-lg bg-violet-500/20 flex items-center justify-center">
              <Plus className="w-4 h-4 text-violet-400" />
            </div>
          )}
          <span className="text-xs font-semibold text-app-fg uppercase tracking-wider">
            {smartPanel
              ? 'Smart Entry'
              : showSmartReview
                ? reviewLabel
                : `Step ${stepIndex + 1} of ${STEPS.length}`}
          </span>
        </div>
        {(currentStep !== 'AMOUNT' || fromSmartEntry) && !smartPanel && (
          <button
            onClick={handleReset}
            className="min-h-11 px-2 text-xs text-[hsl(215,20%,45%)] hover:text-red-400 transition-colors"
          >
            Reset
          </button>
        )}
      </div>

      {!smartPanel && (
        <div className="w-full bg-app-muted h-1 rounded-full overflow-hidden mb-6">
          <div
            className="h-full bg-gradient-to-r from-violet-600 to-cyan-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      <div key={smartPanel ?? currentStep} className="animate-fade-in space-y-4">
        {smartPanel === 'paste' ? (
          <PasteSmsPanel
            onSubmit={handlePasteSms}
            onClose={() => {
              setSmartPanel(null);
              setPasteError(null);
            }}
            error={pasteError}
          />
        ) : smartPanel === 'scan' ? (
          <ScanReceiptPanel
            onResult={handleReceiptResult}
            onClose={() => {
              setSmartPanel(null);
              setScanError(null);
            }}
            error={scanError}
          />
        ) : (
          <>
            {currentStep === 'AMOUNT' && (
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-[hsl(215,20%,45%)]">How much did you spend?</h3>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-3xl font-extrabold text-app-fg opacity-60">₹</span>
                  <input
                    id="driver-expense-amount"
                    ref={amountInputRef}
                    type="number"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="0"
                    className="w-full pl-9 pr-4 py-4 text-4xl font-extrabold bg-transparent text-app-fg border-b border-app-border focus:border-violet-500 focus:outline-none transition-all placeholder:text-[hsl(215,20%,25%)]"
                  />
                </div>
                <div id="driver-smart-entry" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPasteError(null);
                      setSmartPanel('paste');
                    }}
                    className="w-full min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold bg-app-muted border border-dashed border-app-border text-app-fg hover:border-violet-500/50 transition-all"
                  >
                    <ClipboardPaste className="w-4 h-4 text-violet-400" />
                    Paste SMS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScanError(null);
                      setSmartPanel('scan');
                    }}
                    className="w-full min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold bg-app-muted border border-dashed border-app-border text-app-fg hover:border-violet-500/50 transition-all"
                  >
                    <Camera className="w-4 h-4 text-violet-400" />
                    Scan receipt
                  </button>
                </div>
                <p className="text-xs text-[hsl(215,20%,40%)]">Press Enter or click Next to continue</p>
              </div>
            )}

            {currentStep === 'DESCRIPTION' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-medium text-[hsl(215,20%,45%)] mb-1">What was it for?</h3>
                  <input
                    ref={descInputRef}
                    type="text"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="e.g. Groceries, Coffee, Electric bill"
                    className="w-full py-3 text-xl font-semibold bg-transparent text-app-fg border-b border-app-border focus:border-violet-500 focus:outline-none transition-all placeholder:text-[hsl(215,20%,30%)]"
                  />
                </div>

                <div id="driver-expense-suggestions" className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[hsl(215,20%,40%)]">Quick Suggestions</p>
                  <div className="flex flex-wrap gap-2">
                    {suggestions.map((item: string) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setDescription(item);
                          setCategoryTouched(false);
                          categoryTouchedRef.current = false;
                          autoPickedCategoryIdRef.current = null;
                          aiPresentedRef.current = false;
                          setCategorySuggestion(null);
                          const prevTx = expenses.find(
                            e => e.description.trim().toLowerCase() === item.trim().toLowerCase()
                          );
                          if (prevTx) {
                            setSelectedCategoryId(prevTx.categoryId);
                            setSelectedPaymentModeId(prevTx.paymentModeId);
                            setCategoryTouched(true);
                            categoryTouchedRef.current = true;
                            setTimeout(() => {
                              setDirection('next');
                              setCurrentStep('DATE_NOTES');
                            }, 150);
                          } else {
                            setSelectedCategoryId('');
                            setTimeout(() => {
                              setDirection('next');
                              setCurrentStep('CATEGORY');
                            }, 150);
                          }
                        }}
                        className="min-h-11 px-3 py-1.5 rounded-xl text-xs font-medium bg-app-muted border border-app-border text-app-fg hover:border-violet-500/50 hover:bg-app-muted/80 transition-all cursor-pointer"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                {amount && <p className="text-xs text-violet-400 font-medium">Spending: {format(Number(amount))}</p>}
              </div>
            )}

            {currentStep === 'CATEGORY' && (
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-[hsl(215,20%,45%)]">Which category does it fit?</h3>

                <div className="max-h-[200px] overflow-y-auto pr-1 space-y-3">
                  {(['Need', 'Want', 'Saving'] as const).map(type => {
                    const typeCats = categories.filter(c => c.budgetType === type);
                    if (typeCats.length === 0) return null;
                    return (
                      <div key={type} className="space-y-1">
                        <p
                          className={cn(
                            'text-[10px] font-bold uppercase tracking-wider',
                            type === 'Need' ? 'text-sky-400' : type === 'Want' ? 'text-amber-400' : 'text-emerald-400'
                          )}
                        >
                          {type}s
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {typeCats.map(cat => {
                            const isAiSuggested =
                              categorySuggestion?.fromAi === true &&
                              categorySuggestion.categoryId === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => {
                                  setCategoryTouched(true);
                                  categoryTouchedRef.current = true;
                                  setSelectedCategoryId(cat.id);
                                  setTimeout(() => {
                                    setDirection('next');
                                    setCurrentStep('PAYMENT_MODE');
                                  }, 150);
                                }}
                                className={cn(
                                  'min-h-11 px-3 py-2 rounded-xl text-xs font-semibold transition-all border inline-flex items-center',
                                  selectedCategoryId === cat.id
                                    ? 'bg-violet-600 border-violet-500 text-white shadow-md shadow-violet-500/20'
                                    : isAiSuggested
                                      ? 'bg-violet-500/15 border-violet-500/50 text-app-fg'
                                      : 'bg-app-muted border-app-border text-app-fg hover:border-violet-500/50 hover:bg-app-muted/80'
                                )}
                              >
                                {cat.name}
                                {isAiSuggested && <SuggestedBadge />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {currentStep === 'PAYMENT_MODE' && (
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-[hsl(215,20%,45%)]">How did you pay?</h3>

                <div className="flex flex-wrap gap-2 pt-1">
                  {paymentModes.map(pm => (
                    <button
                      key={pm.id}
                      onClick={() => {
                        setSelectedPaymentModeId(pm.id);
                        setTimeout(() => {
                          setDirection('next');
                          setCurrentStep('DATE_NOTES');
                        }, 150);
                      }}
                      className={cn(
                        'min-h-11 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all border',
                        selectedPaymentModeId === pm.id
                          ? 'bg-violet-600 border-violet-500 text-white shadow-md shadow-violet-500/20'
                          : 'bg-app-muted border-app-border text-app-fg hover:border-violet-500/50 hover:bg-app-muted/80'
                      )}
                    >
                      {pm.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {currentStep === 'DATE_NOTES' && (
              <div className="space-y-4">
                <h3 className="text-sm font-medium text-[hsl(215,20%,45%)]">
                  {showSmartReview ? 'Review & edit before saving' : 'Final Details'}
                </h3>

                {showSmartReview && (
                  <div className="space-y-3 p-3 rounded-xl border border-violet-500/25 bg-violet-500/5">
                    <div className="space-y-1">
                      <label className="text-xs text-[hsl(215,20%,45%)] font-medium">
                        Amount
                        {autoFields.has('amount') && <AutoFilledBadge />}
                      </label>
                      {privateMode ? (
                        <div
                          data-testid="smart-entry-amount-private"
                          className="flex items-center justify-between w-full min-h-11 bg-app-muted border border-app-border rounded-lg px-3 py-2 text-sm text-[hsl(215,20%,45%)]"
                        >
                          <span>••••••</span>
                          <span className="text-[10px] text-violet-400 font-semibold uppercase tracking-wider">
                            Private Mode Active
                          </span>
                        </div>
                      ) : (
                        <input
                          type="number"
                          value={amount}
                          onChange={e => {
                            setAmount(e.target.value);
                            clearAuto('amount');
                          }}
                          className="w-full min-h-11 bg-app-muted border border-app-border rounded-lg px-3 py-2 text-sm text-app-fg focus:outline-none focus:ring-1 focus:ring-violet-500"
                        />
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-[hsl(215,20%,45%)] font-medium inline-flex items-center flex-wrap">
                        Description
                        {autoFields.has('description') && !merchantFromAi && <AutoFilledBadge />}
                        {merchantFromAi && <SuggestedBadge />}
                      </label>
                      <input
                        type="text"
                        value={description}
                        onChange={e => {
                          descriptionTouchedRef.current = true;
                          setDescription(e.target.value);
                          setMerchantFromAi(false);
                          clearAuto('description');
                        }}
                        className="w-full min-h-11 bg-app-muted border border-app-border rounded-lg px-3 py-2 text-sm text-app-fg focus:outline-none focus:ring-1 focus:ring-violet-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-[hsl(215,20%,45%)] font-medium inline-flex items-center flex-wrap">
                        Category
                        {autoFields.has('category') && <AutoFilledBadge />}
                        {categorySuggestion?.fromAi &&
                          categorySuggestion.categoryId === selectedCategoryId && (
                            <SuggestedBadge />
                          )}
                      </label>
                      <select
                        value={selectedCategoryId}
                        onChange={e => {
                          setCategoryTouched(true);
                          categoryTouchedRef.current = true;
                          setSelectedCategoryId(e.target.value);
                          clearAuto('category');
                        }}
                        className="w-full min-h-11 bg-app-muted border border-app-border rounded-lg px-3 py-2 text-sm text-app-fg focus:outline-none focus:ring-1 focus:ring-violet-500"
                      >
                        <option value="">Select category…</option>
                        {categories.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.budgetType})
                            {categorySuggestion?.fromAi && categorySuggestion.categoryId === c.id
                              ? ' · Suggested'
                              : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-[hsl(215,20%,45%)] font-medium">
                        Payment mode
                        {autoFields.has('paymentMode') && <AutoFilledBadge />}
                      </label>
                      <select
                        value={selectedPaymentModeId}
                        onChange={e => {
                          setSelectedPaymentModeId(e.target.value);
                          clearAuto('paymentMode');
                        }}
                        className="w-full min-h-11 bg-app-muted border border-app-border rounded-lg px-3 py-2 text-sm text-app-fg focus:outline-none focus:ring-1 focus:ring-violet-500"
                      >
                        <option value="">Select payment mode…</option>
                        {paymentModes.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <span className="text-xs text-[hsl(215,20%,45%)] flex items-center gap-1 font-medium">
                    <Calendar className="w-3.5 h-3.5" /> Date
                    {autoFields.has('date') && <AutoFilledBadge />}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: 'Today', value: toLocalDateString() },
                      { label: 'Yesterday', value: localDateDaysAgo(1) },
                    ].map(dOpt => (
                      <button
                        key={dOpt.label}
                        type="button"
                        onClick={() => {
                          setDate(dOpt.value);
                          clearAuto('date');
                        }}
                        className={cn(
                          'min-h-11 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border',
                          date === dOpt.value
                            ? 'bg-violet-600 border-violet-500 text-white'
                            : 'bg-app-muted border-app-border text-app-fg'
                        )}
                      >
                        {dOpt.label}
                      </button>
                    ))}

                    <input
                      ref={dateInputRef}
                      type="date"
                      value={date}
                      onChange={e => {
                        setDate(e.target.value);
                        clearAuto('date');
                      }}
                      className="min-h-11 bg-app-muted border border-app-border rounded-lg px-2 py-1.5 text-xs text-app-fg focus:outline-none focus:ring-1 focus:ring-violet-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-[hsl(215,20%,45%)] flex items-center gap-1 font-medium">
                    <FileText className="w-3.5 h-3.5" /> Notes (optional)
                  </span>
                  <input
                    type="text"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Add details..."
                    className="w-full min-h-11 bg-app-muted border border-app-border rounded-lg px-3 py-2 text-xs text-app-fg focus:outline-none focus:ring-1 focus:ring-violet-500"
                  />
                </div>

                <div className="p-3 bg-app-muted/40 rounded-xl border border-app-border text-xs space-y-1">
                  <p className="text-[hsl(215,20%,45%)]">
                    {showSmartReview
                      ? entrySource === 'receipt'
                        ? 'Receipt draft preview:'
                        : 'SMS draft preview:'
                      : 'Summary Preview:'}
                  </p>
                  <p className="text-app-fg font-semibold">
                    {format(Number(amount) || 0)} spent on &quot;{description || '—'}&quot;
                  </p>
                  <p className="text-[hsl(215,20%,50%)]">
                    Category: <span className="text-app-fg font-medium">{selectedCategoryName || '—'}</span>
                    {' · '}
                    Mode: <span className="text-app-fg font-medium">{selectedPaymentName || '—'}</span>
                  </p>
                  {showSmartReview && autoFields.size > 0 && (
                    <p className="text-violet-400/90 pt-1">
                      Auto-filled: {[...autoFields].join(', ')}. Edit anything before saving.
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {errorMsg && <p className="text-red-400 text-xs mt-3 animate-pulse">{errorMsg}</p>}

      {!smartPanel && (
        <div className="flex gap-3 mt-6 pt-2 border-t border-app-border/40">
          {currentStep !== 'DATE_NOTES' ? (
            <button
              onClick={handleNext}
              className="w-full min-h-11 flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white font-semibold text-sm transition-all hover:shadow-lg hover:shadow-violet-500/25"
            >
              Continue <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleSave}
              disabled={isSaving || success}
              className={cn(
                'w-full min-h-11 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm transition-all duration-200',
                success
                  ? 'bg-emerald-500 text-white'
                  : 'bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white hover:shadow-lg hover:shadow-violet-500/25'
              )}
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : success ? (
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Saved Successfully!
                </span>
              ) : (
                'Save Expense'
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
