import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Sidebar, MobileNav } from '@/components/Navigation';
import { useAppStore } from '@/store/useAppStore';
import OnboardingFlow from '@/components/OnboardingFlow';
import Dashboard from '@/pages/Dashboard';
import Insights from '@/pages/Insights';
import Weekly from '@/pages/Weekly';
import Calendar from '@/pages/Calendar';
import Settings from '@/pages/Settings';
import { Analytics as VercelAnalytics } from "@vercel/analytics/react"
import Help from '@/pages/Help';
import Ask from '@/pages/Ask';
import { QuickAddExpense } from '@/components/QuickAddExpense';

export default function App() {
  const loadAll = useAppStore(s => s.loadAll);
  const onboarded = useAppStore(s => s.onboarded);
  const quickAddOpen = useAppStore(s => s.quickAddOpen);
  const closeQuickAdd = useAppStore(s => s.closeQuickAdd);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!onboarded) {
    return <OnboardingFlow />;
  }

  return (
    <BrowserRouter>
      <div className="flex min-h-screen bg-app-bg text-app-fg">
        <Sidebar />
        <main className="flex-1 min-w-0 md:ml-64 min-h-screen pt-14 md:pt-0">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="/analytics" element={<Navigate to="/insights" replace />} />
            <Route path="/monthly" element={<Navigate to="/insights" replace />} />
            <Route path="/weekly" element={<Weekly />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/help" element={<Help />} />
            <Route path="/ask" element={<Ask />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <MobileNav />
      </div>

      {quickAddOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
          onClick={closeQuickAdd}
        >
          <div
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl md:rounded-2xl border border-app-border bg-app-card shadow-2xl safe-area-bottom"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-app-border sticky top-0 bg-app-card z-10">
              <h2 className="font-semibold text-app-fg">Add expense</h2>
              <button
                onClick={closeQuickAdd}
                className="min-h-11 min-w-11 px-3 rounded-lg text-sm text-[hsl(215,20%,55%)] hover:bg-app-muted hover:text-app-fg transition-colors"
              >
                Close
              </button>
            </div>
            <div className="p-4 pb-6">
              <QuickAddExpense />
            </div>
          </div>
        </div>
      )}

      <VercelAnalytics />
    </BrowserRouter>
  );
}
