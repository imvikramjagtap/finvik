import React, { useState, useRef, useEffect } from 'react';
import { useAppStore } from '@/store/useAppStore';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_PAYMENT_MODES,
  DEFAULT_SETTINGS
} from '@/lib/storage';
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  DollarSign,
  PieChart,
  ChevronRight,
  Info
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AppSettings } from '@/types';
import { FinvikLogo } from '@/components/FinvikLogo';
import { useMoney } from '@/hooks/useMoney';

type Step = 'WELCOME' | 'SALARY' | 'BUDGET_RULE' | 'WEEKLY_LIMIT' | 'ALL_SET';

const STEPS: Step[] = ['WELCOME', 'SALARY', 'BUDGET_RULE', 'WEEKLY_LIMIT', 'ALL_SET'];

export default function OnboardingFlow() {
  const { saveSettings, completeOnboarding } = useAppStore();
  const { format } = useMoney();

  const [currentStep, setCurrentStep] = useState<Step>('WELCOME');
  const [salary, setSalary] = useState<number>(DEFAULT_SETTINGS.salary.monthlySalary);
  const [ruleType, setRuleType] = useState<'50-30-20' | '60-25-15' | '70-20-10' | 'custom'>('50-30-20');
  const [needPercent, setNeedPercent] = useState<number>(50);
  const [wantPercent, setWantPercent] = useState<number>(30);
  const [savingPercent, setSavingPercent] = useState<number>(20);
  const [weeklyLimit, setWeeklyLimit] = useState<number>(DEFAULT_SETTINGS.weeklyLimit.amount);

  const salaryInputRef = useRef<HTMLInputElement>(null);
  const limitInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (currentStep === 'SALARY') {
      salaryInputRef.current?.focus();
    } else if (currentStep === 'WEEKLY_LIMIT') {
      limitInputRef.current?.focus();
    }
  }, [currentStep]);

  const stepIndex = STEPS.indexOf(currentStep);

  const handlePresetSelect = (preset: '50-30-20' | '60-25-15' | '70-20-10' | 'custom') => {
    setRuleType(preset);
    if (preset === '50-30-20') {
      setNeedPercent(50);
      setWantPercent(30);
      setSavingPercent(20);
    } else if (preset === '60-25-15') {
      setNeedPercent(60);
      setWantPercent(25);
      setSavingPercent(15);
    } else if (preset === '70-20-10') {
      setNeedPercent(70);
      setWantPercent(20);
      setSavingPercent(10);
    }
  };

  const isRuleValid = needPercent + wantPercent + savingPercent === 100;

  const handleNext = () => {
    if (currentStep === 'SALARY' && (salary <= 0 || isNaN(salary))) return;
    if (currentStep === 'BUDGET_RULE' && !isRuleValid) return;
    if (currentStep === 'WEEKLY_LIMIT' && (weeklyLimit < 0 || isNaN(weeklyLimit))) return;

    const nextIdx = stepIndex + 1;
    if (nextIdx < STEPS.length) {
      setCurrentStep(STEPS[nextIdx]);
    }
  };

  const handleBack = () => {
    const prevIdx = stepIndex - 1;
    if (prevIdx >= 0) {
      setCurrentStep(STEPS[prevIdx]);
    }
  };

  const handleSkip = () => {
    completeOnboarding();
  };

  const handleFinish = () => {
    const finalSettings: AppSettings = {
      salary: { monthlySalary: salary },
      budgetRule: { needPercent, wantPercent, savingPercent },
      weeklyLimit: { amount: weeklyLimit }
    };

    saveSettings(finalSettings);
    localStorage.setItem('myfintech_categories', JSON.stringify(DEFAULT_CATEGORIES));
    localStorage.setItem('myfintech_payment_modes', JSON.stringify(DEFAULT_PAYMENT_MODES));
    completeOnboarding();
  };

  return (
    <div className="fixed inset-0 z-50 bg-app-bg text-app-fg flex flex-col justify-between p-6 md:p-12 overflow-y-auto">
      <div className="flex items-center justify-between max-w-2xl mx-auto w-full">
        {currentStep !== 'WELCOME' && currentStep !== 'ALL_SET' ? (
          <button
            onClick={handleBack}
            className="flex items-center gap-1.5 text-xs text-[hsl(215,20%,45%)] hover:text-app-fg transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
        ) : (
          <div className="w-4" />
        )}

        {currentStep !== 'ALL_SET' ? (
          <button
            onClick={handleSkip}
            className="text-xs text-[hsl(215,20%,45%)] hover:text-red-400 transition-colors"
          >
            Skip setup
          </button>
        ) : null}
      </div>

      <div className="flex-1 flex flex-col justify-center max-w-xl mx-auto w-full py-8 md:py-12">
        <div key={currentStep} className="animate-fade-in space-y-6">

          {currentStep === 'WELCOME' && (
            <div className="space-y-6 text-center">
              <div className="flex items-center justify-center mx-auto">
                <FinvikLogo size={72} />
              </div>
              <div className="space-y-2">
                <h1 className="text-3xl font-extrabold tracking-tight text-white md:text-4xl">
                  Welcome to <span className="gradient-text">FinVik</span>
                </h1>
                <p className="text-sm text-[hsl(215,20%,50%)] max-w-md mx-auto">
                  A clean, lightweight expense manager focused on the 50/30/20 budget framework. No spreadsheets, no complex setup.
                </p>
              </div>
              <div className="p-4 bg-app-card border border-app-border rounded-2xl flex items-start gap-3 text-left">
                <Info className="w-4 h-4 text-violet-400 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-[hsl(215,20%,45%)] leading-relaxed">
                  <strong>Completely Private:</strong> All your data is stored locally in your browser. We never send your financial details to any server.
                </p>
              </div>
            </div>
          )}

          {currentStep === 'SALARY' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-violet-400 font-semibold text-xs tracking-wider uppercase">
                  <DollarSign className="w-3.5 h-3.5" /> step 1 of 3
                </div>
                <h2 className="text-2xl font-bold text-white">Monthly salary</h2>
                <p className="text-xs text-[hsl(215,20%,45%)]">
                  Enter your monthly income to automatically calculate your Need/Want/Saving budget allocations.
                </p>
              </div>
              <div className="relative flex items-center">
                <span className="absolute left-3 text-4xl font-extrabold text-app-fg opacity-60">₹</span>
                <input
                  ref={salaryInputRef}
                  type="number"
                  value={salary || ''}
                  onChange={e => setSalary(Number(e.target.value))}
                  placeholder="0"
                  className="w-full pl-9 pr-4 py-4 text-4xl font-extrabold bg-transparent text-app-fg border-b border-app-border focus:border-violet-500 focus:outline-none transition-all placeholder:text-[hsl(215,20%,25%)]"
                />
              </div>
              <p className="text-[10px] text-[hsl(215,20%,40%)]">You can change this anytime from settings.</p>
            </div>
          )}

          {currentStep === 'BUDGET_RULE' && (
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-violet-400 font-semibold text-xs tracking-wider uppercase">
                  <PieChart className="w-3.5 h-3.5" /> step 2 of 3
                </div>
                <h2 className="text-2xl font-bold text-white">Budget Allocation</h2>
                <p className="text-xs text-[hsl(215,20%,45%)]">
                  Choose how your salary is split. The 50/30/20 framework is recommended.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { id: '50-30-20', label: '50/30/20 Rule', desc: 'Standard Balanced' },
                  { id: '60-25-15', label: '60/25/15 Rule', desc: 'High Needs' },
                  { id: '70-20-10', label: '70/20/10 Rule', desc: 'Aggressive Bills' },
                  { id: 'custom', label: 'Custom split', desc: 'Design your own' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handlePresetSelect(opt.id as '50-30-20' | '60-25-15' | '70-20-10' | 'custom')}
                    className={cn(
                      "p-4 rounded-xl text-left border transition-all cursor-pointer",
                      ruleType === opt.id
                        ? "bg-violet-600/10 border-violet-500 text-white"
                        : "bg-app-card border-app-border text-[hsl(215,20%,65%)] hover:bg-app-muted"
                    )}
                  >
                    <p className="font-semibold text-sm">{opt.label}</p>
                    <p className="text-[10px] text-[hsl(215,20%,45%)] mt-0.5">{opt.desc}</p>
                  </button>
                ))}
              </div>

              <div className="bg-app-card p-4 rounded-2xl border border-app-border space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-sky-400 uppercase tracking-wider block mb-1">Needs (%)</label>
                    <input
                      type="number"
                      disabled={ruleType !== 'custom'}
                      value={needPercent}
                      onChange={e => setNeedPercent(Number(e.target.value))}
                      className="w-full bg-app-muted border border-app-border rounded-lg px-2.5 py-1.5 text-center text-sm font-bold text-white focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:opacity-80"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block mb-1">Wants (%)</label>
                    <input
                      type="number"
                      disabled={ruleType !== 'custom'}
                      value={wantPercent}
                      onChange={e => setWantPercent(Number(e.target.value))}
                      className="w-full bg-app-muted border border-app-border rounded-lg px-2.5 py-1.5 text-center text-sm font-bold text-white focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:opacity-80"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block mb-1">Savings (%)</label>
                    <input
                      type="number"
                      disabled={ruleType !== 'custom'}
                      value={savingPercent}
                      onChange={e => setSavingPercent(Number(e.target.value))}
                      className="w-full bg-app-muted border border-app-border rounded-lg px-2.5 py-1.5 text-center text-sm font-bold text-white focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:opacity-80"
                    />
                  </div>
                </div>

                <div className="flex justify-between items-center text-xs">
                  <span className="text-[hsl(215,20%,45%)]">Total splits sum:</span>
                  <span className={cn("font-bold", isRuleValid ? "text-emerald-400" : "text-red-400")}>
                    {needPercent + wantPercent + savingPercent}% {isRuleValid ? '✓' : '(must equal 100%)'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {currentStep === 'WEEKLY_LIMIT' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-violet-400 font-semibold text-xs tracking-wider uppercase">
                  <DollarSign className="w-3.5 h-3.5" /> step 3 of 3
                </div>
                <h2 className="text-2xl font-bold text-white">Weekly Spending limit</h2>
                <p className="text-xs text-[hsl(215,20%,45%)]">
                  Set a weekly spending target to receive real-time warnings when you overspend.
                </p>
              </div>
              <div className="relative flex items-center">
                <span className="absolute left-3 text-4xl font-extrabold text-app-fg opacity-60">₹</span>
                <input
                  ref={limitInputRef}
                  type="number"
                  value={weeklyLimit || ''}
                  onChange={e => setWeeklyLimit(Number(e.target.value))}
                  placeholder="0"
                  className="w-full pl-9 pr-4 py-4 text-4xl font-extrabold bg-transparent text-app-fg border-b border-app-border focus:border-violet-500 focus:outline-none transition-all placeholder:text-[hsl(215,20%,25%)]"
                />
              </div>
              <p className="text-[10px] text-[hsl(215,20%,40%)]">A standard starting recommendation is around 10-15% of salary. Categories and payment modes use defaults — edit them anytime in Settings.</p>
            </div>
          )}

          {currentStep === 'ALL_SET' && (
            <div className="space-y-6 text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto text-emerald-400">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-white">Setup completed!</h2>
                <p className="text-xs text-[hsl(215,20%,45%)]">
                  Your FinVik account is configured and ready to roll.
                </p>
              </div>

              <div className="bg-app-card border border-app-border p-5 rounded-2xl text-left text-xs space-y-2.5 max-w-sm mx-auto">
                <div className="flex justify-between">
                  <span className="text-[hsl(215,20%,45%)]">Monthly income:</span>
                  <span className="text-app-fg font-semibold">{format(salary)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[hsl(215,20%,45%)]">Budget distribution:</span>
                  <span className="text-app-fg font-semibold">{needPercent}/{wantPercent}/{savingPercent}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[hsl(215,20%,45%)]">Categories:</span>
                  <span className="text-app-fg font-semibold">{DEFAULT_CATEGORIES.length} defaults</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[hsl(215,20%,45%)]">Payment modes:</span>
                  <span className="text-app-fg font-semibold">{DEFAULT_PAYMENT_MODES.length} defaults</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[hsl(215,20%,45%)]">Weekly limit:</span>
                  <span className="text-app-fg font-semibold">{format(weeklyLimit)}</span>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      <div className="max-w-xl mx-auto w-full space-y-4">
        {currentStep !== 'WELCOME' && currentStep !== 'ALL_SET' ? (
          <div className="flex justify-center items-center gap-1.5 py-2">
            {STEPS.slice(1, -1).map((s) => {
              const active = STEPS.indexOf(s) <= stepIndex;
              return (
                <div
                  key={s}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300",
                    active ? "bg-violet-500 w-4" : "bg-app-muted w-1.5"
                  )}
                />
              );
            })}
          </div>
        ) : null}

        {currentStep === 'WELCOME' ? (
          <button
            onClick={() => setCurrentStep('SALARY')}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 hover:from-violet-500 hover:to-cyan-500 text-white font-semibold text-sm transition-all hover:shadow-lg hover:shadow-violet-500/25 cursor-pointer"
          >
            Get Started <ChevronRight className="w-4 h-4" />
          </button>
        ) : currentStep === 'ALL_SET' ? (
          <button
            onClick={handleFinish}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 hover:from-violet-500 hover:to-cyan-500 text-white font-semibold text-sm transition-all hover:shadow-lg hover:shadow-violet-500/25 cursor-pointer"
          >
            Enter Dashboard <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={handleNext}
            disabled={
              (currentStep === 'SALARY' && (salary <= 0 || isNaN(salary))) ||
              (currentStep === 'BUDGET_RULE' && !isRuleValid) ||
              (currentStep === 'WEEKLY_LIMIT' && (weeklyLimit < 0 || isNaN(weeklyLimit)))
            }
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 hover:from-violet-500 hover:to-cyan-500 text-white font-semibold text-sm transition-all hover:shadow-lg hover:shadow-violet-500/25 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            Continue <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
