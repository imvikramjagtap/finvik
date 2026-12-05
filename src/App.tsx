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

export default function App() {
  const loadAll = useAppStore(s => s.loadAll);
  const onboarded = useAppStore(s => s.onboarded);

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
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <MobileNav />
      </div>
      <VercelAnalytics />
    </BrowserRouter>
  );
}
