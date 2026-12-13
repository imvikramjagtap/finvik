import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAppStore } from '@/store/useAppStore';
import { downloadFile, cn } from '@/lib/utils';
import { useMoney } from '@/hooks/useMoney';
import { storageService } from '@/lib/storage';
import {
  Plus, Trash2, Edit2, Check, X, Download, Upload,
  DollarSign, CreditCard, Tag, AlertTriangle, Sun, Moon, HelpCircle, ChevronRight, Palette,
  MessageSquareText
} from 'lucide-react';
import type { Category, PaymentMode } from '@/types';
import OnDeviceAiSection from '@/components/settings/OnDeviceAiSection';
import AskFinvikSection from '@/components/settings/AskFinvikSection';
import ImportTransactionsDialog from '@/components/settings/ImportTransactionsDialog';

const settingsSchema = z.object({
  monthlySalary: z.number().min(1, 'Salary must be positive'),
  needPercent: z.number().min(1).max(100),
  wantPercent: z.number().min(1).max(100),
  savingPercent: z.number().min(1).max(100),
  weeklyLimit: z.number().min(0),
}).refine(d => d.needPercent + d.wantPercent + d.savingPercent === 100, {
  message: 'Percentages must sum to 100',
  path: ['needPercent'],
});

type SettingsForm = z.infer<typeof settingsSchema>;

function SectionHeader({ icon: Icon, title, description }: { icon: React.ElementType; title: string; description: string }) {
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

const inputCls = 'w-full bg-app-muted border border-app-border rounded-lg px-3 py-2.5 text-sm text-app-fg focus:outline-none focus:ring-2 focus:ring-violet-500/50 placeholder:text-[hsl(215,20%,30%)]';
const cardCls = 'rounded-2xl border border-app-border bg-app-card p-6 animate-fade-in';

export default function Settings() {
  const {
    settings, saveSettings,
    expenses,
    categories, addCategory, updateCategory, deleteCategory,
    paymentModes, addPaymentMode, updatePaymentMode, deletePaymentMode,
    importData, resetData,
    privateMode,
    theme, toggleTheme,
  } = useAppStore();
  const { format } = useMoney();

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showImportTransactions, setShowImportTransactions] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'category'; id: string; name: string; usage: number }
    | { kind: 'payment'; id: string; name: string; usage: number }
    | null
  >(null);

  // Settings form
  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty }, reset } = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      monthlySalary: settings.salary.monthlySalary,
      needPercent: settings.budgetRule.needPercent,
      wantPercent: settings.budgetRule.wantPercent,
      savingPercent: settings.budgetRule.savingPercent,
      weeklyLimit: settings.weeklyLimit.amount,
    },
  });

  const onSaveSettings = async (data: SettingsForm) => {
    saveSettings({
      salary: { monthlySalary: data.monthlySalary },
      budgetRule: { needPercent: data.needPercent, wantPercent: data.wantPercent, savingPercent: data.savingPercent },
      weeklyLimit: { amount: data.weeklyLimit },
    });
    reset(data);
  };

  // Category management
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<Category['budgetType']>('Need');
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatType, setEditCatType] = useState<Category['budgetType']>('Need');

  const [newPmName, setNewPmName] = useState('');
  const [editingPm, setEditingPm] = useState<string | null>(null);
  const [editPmName, setEditPmName] = useState('');

  function handleAddCategory() {
    if (!newCatName.trim()) return;
    addCategory({ name: newCatName.trim(), budgetType: newCatType });
    setNewCatName('');
  }

  function startEditCat(cat: Category) {
    setEditingCat(cat.id);
    setEditCatName(cat.name);
    setEditCatType(cat.budgetType);
  }

  function saveEditCat(id: string) {
    if (editCatName.trim()) {
      updateCategory(id, { name: editCatName.trim(), budgetType: editCatType });
    }
    setEditingCat(null);
  }

  function handleAddPm() {
    if (!newPmName.trim()) return;
    addPaymentMode({ name: newPmName.trim() });
    setNewPmName('');
  }

  function startEditPm(pm: PaymentMode) {
    setEditingPm(pm.id);
    setEditPmName(pm.name);
  }

  function saveEditPm(id: string) {
    if (editPmName.trim()) updatePaymentMode(id, { name: editPmName.trim() });
    setEditingPm(null);
  }

  function requestDeleteCategory(cat: Category) {
    const usage = expenses.filter(e => e.categoryId === cat.id).length;
    setDeleteTarget({ kind: 'category', id: cat.id, name: cat.name, usage });
  }

  function requestDeletePayment(pm: PaymentMode) {
    const usage = expenses.filter(e => e.paymentModeId === pm.id).length;
    setDeleteTarget({ kind: 'payment', id: pm.id, name: pm.name, usage });
  }

  function confirmDeleteTarget() {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'category') deleteCategory(deleteTarget.id);
    else deletePaymentMode(deleteTarget.id);
    setDeleteTarget(null);
  }

  function handleExportJSON() {
    if (privateMode) return;
    downloadFile(storageService.exportJSON(), 'myfintech-export.json', 'application/json');
  }
  function handleExportCSV() {
    if (privateMode) return;
    downloadFile(storageService.exportCSV(), 'myfintech-expenses.csv', 'text/csv');
  }
  function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        importData(ev.target?.result as string);
        alert('Data imported successfully!');
      } catch {
        alert('Failed to import. Please check the file format.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  const typeBadge = {
    Need: 'bg-sky-400/10 text-sky-400 border-sky-400/20',
    Want: 'bg-amber-400/10 text-amber-400 border-amber-400/20',
    Saving: 'bg-emerald-400/10 text-emerald-400 border-emerald-400/20',
  };

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-6 pb-24 md:pb-8">
      <div className="animate-fade-in">
        <h1 className="text-2xl font-bold text-app-fg">Settings</h1>
        <p className="text-[hsl(215,20%,45%)] text-sm mt-0.5">Configure your financial setup</p>
      </div>

      <div id="driver-appearance" className={cardCls}>
        <SectionHeader icon={Palette} title="Appearance" description="Theme and guides" />
        <div className="space-y-3">
          <button
            id="driver-theme-toggle"
            type="button"
            onClick={toggleTheme}
            className="flex items-center justify-between w-full min-h-11 px-3 py-2.5 rounded-xl bg-app-muted border border-app-border text-sm font-medium text-app-fg hover:opacity-90 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3">
              {theme === 'dark' ? <Moon className="w-4 h-4 text-violet-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
              <span>{theme === 'dark' ? 'Dark mode' : 'Light mode'}</span>
            </span>
            <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-app-card border border-app-border text-[hsl(215,20%,45%)]">
              Theme
            </span>
          </button>

          <Link
            id="driver-settings-help"
            to="/help"
            className="flex items-center justify-between w-full min-h-11 px-3 py-2.5 rounded-xl bg-app-muted border border-app-border text-sm font-medium text-app-fg hover:opacity-90 transition-colors"
          >
            <span className="flex items-center gap-3">
              <HelpCircle className="w-4 h-4 text-violet-400" />
              <span>Help & Guides</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[hsl(215,20%,45%)]" />
          </Link>

          <Link
            id="driver-settings-ask"
            to="/ask"
            className="flex items-center justify-between w-full min-h-11 px-3 py-2.5 rounded-xl bg-app-muted border border-app-border text-sm font-medium text-app-fg hover:opacity-90 transition-colors"
          >
            <span className="flex items-center gap-3">
              <MessageSquareText className="w-4 h-4 text-cyan-400" />
              <span>Ask finvik</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[hsl(215,20%,45%)]" />
          </Link>
        </div>
      </div>

      <div id="driver-salary-input" className={cardCls}>
        <SectionHeader icon={DollarSign} title="Salary & Budget Rule" description="50/30/20 rule configuration" />
        <form onSubmit={handleSubmit(onSaveSettings)} className="space-y-4">
          <div>
            <label className="text-xs text-[hsl(215,20%,45%)] mb-1.5 block font-medium">Monthly Salary (₹)</label>
            {privateMode ? (
              <div className="flex items-center justify-between w-full bg-app-muted border border-app-border rounded-lg px-3 py-2.5 text-sm text-[hsl(215,20%,45%)]">
                <span>••••••</span>
                <span className="text-[10px] text-violet-400 font-semibold uppercase tracking-wider">Private Mode Active</span>
              </div>
            ) : (
              <>
                <input type="number" {...register('monthlySalary', { valueAsNumber: true })} className={inputCls} />
                {errors.monthlySalary && <p className="text-red-400 text-xs mt-1">{errors.monthlySalary.message}</p>}
              </>
            )}
          </div>
          <div id="driver-budget-rule" className="grid grid-cols-3 gap-3">
            {([['needPercent', 'Needs %', '#38bdf8'], ['wantPercent', 'Wants %', '#fbbf24'], ['savingPercent', 'Savings %', '#4ade80']] as const).map(([field, label, color]) => (
              <div key={field}>
                <label className="text-xs mb-1.5 block font-medium" style={{ color }}>{label}</label>
                <input type="number" min={0} max={100} {...register(field, { valueAsNumber: true })} className={inputCls} />
              </div>
            ))}
          </div>
          {errors.needPercent && <p className="text-red-400 text-xs">{errors.needPercent.message}</p>}
          <div>
            <label className="text-xs text-[hsl(215,20%,45%)] mb-1.5 block font-medium">Weekly Spending Limit (₹)</label>
            {privateMode ? (
              <div className="flex items-center justify-between w-full bg-app-muted border border-app-border rounded-lg px-3 py-2.5 text-sm text-[hsl(215,20%,45%)]">
                <span>{format(settings.weeklyLimit.amount)}</span>
                <span className="text-[10px] text-violet-400 font-semibold uppercase tracking-wider">Private Mode Active</span>
              </div>
            ) : (
              <input type="number" {...register('weeklyLimit', { valueAsNumber: true })} className={inputCls} />
            )}
          </div>
          <div className="flex gap-3">
            <button type="submit"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white text-sm font-semibold transition-all disabled:opacity-50"
              disabled={isSubmitting || !isDirty}>
              Save Settings
            </button>
            {!isDirty && <span className="self-center text-xs text-emerald-400">✓ Saved</span>}
          </div>
        </form>
      </div>

      {/* Categories */}
      <div id="driver-settings-categories" className={cardCls}>
        <SectionHeader icon={Tag} title="Categories" description="Manage expense categories" />

        {/* Add new */}
        <div className="flex gap-2 mb-4">
          <input value={newCatName} onChange={e => setNewCatName(e.target.value)} placeholder="Category name..."
            onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
            className={cn(inputCls, 'flex-1')} />
          <select value={newCatType} onChange={e => setNewCatType(e.target.value as Category['budgetType'])}
            className="bg-app-muted border border-app-border rounded-lg px-3 py-2.5 text-sm text-app-fg focus:outline-none focus:ring-2 focus:ring-violet-500/50">
            <option value="Need" className="bg-app-card text-app-fg">Need</option>
            <option value="Want" className="bg-app-card text-app-fg">Want</option>
            <option value="Saving" className="bg-app-card text-app-fg">Saving</option>
          </select>
          <button onClick={handleAddCategory}
            className="px-3 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white transition-colors flex-shrink-0">
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* List grouped by type */}
        {(['Need', 'Want', 'Saving'] as const).map(type => {
          const typeCats = categories.filter(c => c.budgetType === type);
          if (typeCats.length === 0) return null;
          return (
            <div key={type} className="mb-4">
              <p className={cn('text-xs font-semibold mb-2 uppercase tracking-wider', typeBadge[type].split(' ')[1])}>{type}</p>
              <div className="space-y-1.5">
                {typeCats.map(cat => (
                  <div key={cat.id} className="flex items-center gap-2 p-2.5 rounded-xl bg-app-muted border border-app-border">
                    {editingCat === cat.id ? (
                      <>
                        <input value={editCatName} onChange={e => setEditCatName(e.target.value)} autoFocus
                          className="flex-1 bg-transparent text-sm text-app-fg focus:outline-none" />
                        <select value={editCatType} onChange={e => setEditCatType(e.target.value as Category['budgetType'])}
                          className="bg-app-card border border-app-border text-xs text-app-fg rounded px-1 py-0.5">
                          <option value="Need">Need</option>
                          <option value="Want">Want</option>
                          <option value="Saving">Saving</option>
                        </select>
                        <button onClick={() => saveEditCat(cat.id)} className="text-emerald-400 hover:text-emerald-300 transition-colors">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setEditingCat(null)} className="text-[hsl(215,20%,45%)] hover:text-app-fg transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="flex-1 text-sm text-app-fg">{cat.name}</span>
                        <button onClick={() => startEditCat(cat)} aria-label={`Edit ${cat.name}`}
                          className="min-h-11 min-w-11 inline-flex items-center justify-center text-[hsl(215,20%,35%)] hover:text-violet-400 transition-colors">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => requestDeleteCategory(cat)} aria-label={`Delete ${cat.name}`}
                          className="min-h-11 min-w-11 inline-flex items-center justify-center text-[hsl(215,20%,35%)] hover:text-red-400 transition-colors">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Payment Modes */}
      <div id="driver-settings-payment-modes" className={cardCls}>
        <SectionHeader icon={CreditCard} title="Payment Modes" description="Manage payment methods" />
        <div className="flex gap-2 mb-4">
          <input value={newPmName} onChange={e => setNewPmName(e.target.value)} placeholder="Payment mode name..."
            onKeyDown={e => e.key === 'Enter' && handleAddPm()}
            className={cn(inputCls, 'flex-1')} />
          <button onClick={handleAddPm}
            className="px-3 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white transition-colors flex-shrink-0">
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-1.5">
          {paymentModes.map(pm => (
            <div key={pm.id} className="flex items-center gap-2 p-2.5 rounded-xl bg-app-muted border border-app-border">
              {editingPm === pm.id ? (
                <>
                  <input value={editPmName} onChange={e => setEditPmName(e.target.value)} autoFocus
                    className="flex-1 bg-transparent text-sm text-app-fg focus:outline-none" />
                  <button onClick={() => saveEditPm(pm.id)} className="text-emerald-400 hover:text-emerald-300 transition-colors">
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => setEditingPm(null)} className="text-[hsl(215,20%,45%)] hover:text-app-fg transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm text-app-fg">{pm.name}</span>
                  <button onClick={() => startEditPm(pm)} aria-label={`Edit ${pm.name}`}
                    className="min-h-11 min-w-11 inline-flex items-center justify-center text-[hsl(215,20%,35%)] hover:text-violet-400 transition-colors">
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => requestDeletePayment(pm)} aria-label={`Delete ${pm.name}`}
                    className="min-h-11 min-w-11 inline-flex items-center justify-center text-[hsl(215,20%,35%)] hover:text-red-400 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <OnDeviceAiSection />
      <AskFinvikSection />

      <div className={cardCls}>
        <SectionHeader icon={Download} title="Data Management" description="Export or import your financial data" />
        <div className="space-y-3">
          {privateMode && (
            <p className="text-xs text-amber-500 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              Turn off Private Mode to export. Exports include full amounts and salary — they are never masked or rewritten.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleExportJSON}
              disabled={privateMode}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-app-border text-sm text-[hsl(215,20%,65%)] hover:bg-app-muted hover:text-app-fg transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
            >
              <Download className="w-4 h-4" />
              Export JSON
            </button>
            <button
              onClick={handleExportCSV}
              disabled={privateMode}
              className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-app-border text-sm text-[hsl(215,20%,65%)] hover:bg-app-muted hover:text-app-fg transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          </div>
          <label className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-violet-500/30 text-sm text-violet-400 hover:bg-violet-500/10 transition-all cursor-pointer">
            <Upload className="w-4 h-4" />
            Import JSON backup
            <input type="file" accept=".json" className="hidden" onChange={handleImport} />
          </label>
          <button
            type="button"
            onClick={() => setShowImportTransactions(true)}
            className="flex w-full items-center justify-center gap-2 py-2.5 rounded-xl border border-cyan-500/30 text-sm text-cyan-400 hover:bg-cyan-500/10 transition-all"
          >
            <Upload className="w-4 h-4" />
            Import transactions
          </button>
          <p className="text-[11px] text-[hsl(215,20%,45%)]">
            Backup import replaces all data. Transaction import merges expense rows from a finvikImport JSON file and never wipes existing entries.
          </p>
        </div>
      </div>

      <ImportTransactionsDialog
        open={showImportTransactions}
        onClose={() => setShowImportTransactions(false)}
      />

      {/* Danger Zone */}
      <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 animate-fade-in">
        <SectionHeader icon={AlertTriangle} title="Danger Zone" description="Irreversible actions" />
        <div className="bg-app-card border border-red-500/20 rounded-xl p-5">
          <h3 className="font-semibold text-app-fg mb-2">Reset Application Data</h3>
          <p className="text-xs text-[hsl(215,20%,45%)] mb-4">
            This will permanently delete all your expenses, custom categories, payment modes, and settings. This action cannot be undone.
          </p>
          <button
            onClick={() => setShowResetConfirm(true)}
            className="px-4 py-2 rounded-lg bg-red-500/10 text-red-500 text-sm font-medium hover:bg-red-500 hover:text-white transition-all"
          >
            Reset All Data
          </button>
        </div>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-app-card border border-app-border rounded-2xl p-6 max-w-sm w-full shadow-2xl relative animate-slide-in">
            <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6 text-red-500" />
            </div>
            <h2 className="text-xl font-bold text-app-fg mb-2">
              Delete {deleteTarget.kind === 'category' ? 'category' : 'payment mode'}?
            </h2>
            <p className="text-sm text-[hsl(215,20%,45%)] mb-2">
              Remove <span className="font-semibold text-app-fg">{deleteTarget.name}</span>?
            </p>
            {deleteTarget.usage > 0 && (
              <p className="text-sm text-amber-500 mb-4">
                {deleteTarget.usage} expense{deleteTarget.usage === 1 ? '' : 's'} currently use this{' '}
                {deleteTarget.kind === 'category' ? 'category' : 'payment mode'}. Those expenses will keep the old id until you edit them.
              </p>
            )}
            {deleteTarget.usage === 0 && (
              <p className="text-sm text-[hsl(215,20%,45%)] mb-4">This action cannot be undone.</p>
            )}
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 min-h-11 py-2.5 rounded-xl border border-app-border text-sm font-semibold text-app-fg hover:bg-app-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteTarget}
                className="flex-1 min-h-11 py-2.5 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-app-card border border-app-border rounded-2xl p-6 max-w-sm w-full shadow-2xl relative animate-slide-in">
            <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6 text-red-500" />
            </div>
            <h2 className="text-xl font-bold text-app-fg mb-2">Are you absolutely sure?</h2>
            <p className="text-sm text-[hsl(215,20%,45%)] mb-6">
              This will wipe everything. All your financial history, categories, and settings will be permanently lost.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-app-border text-sm font-semibold text-app-fg hover:bg-app-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowResetConfirm(false);
                  resetData();
                }}
                className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition-colors shadow-lg shadow-red-500/20"
              >
                Yes, reset it all
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
