import React, { useMemo, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { calcDailySpend, calcCategoryBreakdown } from '@/lib/calculations/monthly';
import { calcMonthlyTrend, calcSpendingPercentages } from '@/lib/calculations/analytics';
import { getCurrentMonth, getMonthLabel, getLast12Months, cn } from '@/lib/utils';
import { Amount } from '@/components/Amount';
import { useMoney } from '@/hooks/useMoney';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, LineChart, Line, Legend,
} from 'recharts';
import { ChevronLeft, ChevronRight } from 'lucide-react';

function addMonths(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function truncateLabel(value: string, max = 10): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

const typeColors = { Need: '#38bdf8', Want: '#fbbf24', Saving: '#4ade80' };
const typeBadge = {
  Need: 'bg-sky-400/10 text-sky-400 border-sky-400/20',
  Want: 'bg-amber-400/10 text-amber-400 border-amber-400/20',
  Saving: 'bg-emerald-400/10 text-emerald-400 border-emerald-400/20',
};

const tooltipStyle = {
  contentStyle: { backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' },
  labelStyle: { color: 'hsl(var(--foreground))' },
  itemStyle: { color: 'hsl(var(--muted-foreground))' },
};

export default function Insights() {
  const { expenses, categories } = useAppStore();
  const { format, formatAxis } = useMoney();
  const [month, setMonth] = useState(getCurrentMonth());
  const last12 = getLast12Months();

  const dailySpend = useMemo(() => calcDailySpend(expenses, month), [expenses, month]);
  const categoryBreakdown = useMemo(
    () => calcCategoryBreakdown(expenses, categories, month),
    [expenses, categories, month]
  );
  const percentages = useMemo(
    () => calcSpendingPercentages(expenses, categories, month),
    [expenses, categories, month]
  );
  const monthlyTrend = useMemo(
    () => calcMonthlyTrend(expenses, categories, last12),
    [expenses, categories, last12]
  );

  const totalSpent = useMemo(() => dailySpend.reduce((acc, d) => acc + d.amount, 0), [dailySpend]);
  const chartData = dailySpend.map(d => ({
    day: parseInt(d.date.split('-')[2], 10),
    amount: d.amount,
  }));

  const barData = categoryBreakdown.slice(0, 10).map(cat => ({
    ...cat,
    shortName: truncateLabel(cat.categoryName, 10),
  }));

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-6 pb-24 md:pb-8">
      <div className="flex items-center justify-between animate-fade-in gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-app-fg">Insights</h1>
          <p className="text-[hsl(215,20%,45%)] text-sm mt-0.5 truncate">
            Total spent: {format(totalSpent)}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => setMonth(m => addMonths(m, -1))}
            className="w-9 h-9 rounded-lg bg-app-muted flex items-center justify-center hover:opacity-80 border border-app-border text-[hsl(215,20%,55%)] transition-colors"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-medium text-app-fg min-w-[120px] sm:min-w-[140px] text-center">
            {getMonthLabel(month)}
          </span>
          <button
            onClick={() => setMonth(m => addMonths(m, 1))}
            className="w-9 h-9 rounded-lg bg-app-muted flex items-center justify-center hover:opacity-80 border border-app-border text-[hsl(215,20%,55%)] transition-colors"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div id="driver-insights-allocation" className="rounded-2xl border border-app-border bg-app-card p-5 md:p-6 animate-fade-in">
        <h2 className="font-semibold text-app-fg mb-4">Spending Allocation</h2>
        <div className="grid grid-cols-3 gap-3 md:gap-4">
          {([['Need', percentages.need, '#38bdf8'], ['Want', percentages.want, '#fbbf24'], ['Saving', percentages.saving, '#4ade80']] as const).map(([type, pct, color]) => (
            <div key={type} className="text-center">
              <div className="text-2xl md:text-3xl font-bold mb-1" style={{ color }}>{pct}%</div>
              <div className="text-xs text-[hsl(215,20%,45%)]">{type}</div>
              <div className="mt-2 w-full bg-app-muted border border-app-border/10 rounded-full h-2 overflow-hidden">
                <div className="h-2 rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: color }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div id="driver-insights-daily" className="rounded-2xl border border-app-border bg-app-card p-4 md:p-6 animate-fade-in">
        <h2 className="font-semibold text-app-fg mb-5">Daily Spending</h2>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
            <defs>
              <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="day" tick={{ fill: 'hsl(215,20%,45%)', fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis
              width={40}
              tick={{ fill: 'hsl(215,20%,45%)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatAxis}
            />
            <Tooltip {...tooltipStyle} formatter={(v: any) => format(Number(v || 0))} labelFormatter={v => `Day ${v}`} />
            <Area type="monotone" dataKey="amount" name="Spent" stroke="#8b5cf6" strokeWidth={2} fill="url(#spendGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div id="driver-insights-categories" className="rounded-2xl border border-app-border bg-app-card p-4 md:p-6 animate-fade-in">
        <h2 className="font-semibold text-app-fg mb-5">Category Breakdown</h2>
        {barData.length === 0 ? (
          <p className="text-[hsl(215,20%,35%)] text-sm text-center py-8">No data for this month</p>
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(220, barData.length * 36)}>
            <BarChart data={barData} layout="vertical" margin={{ left: 4, right: 12, top: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fill: 'hsl(215,20%,45%)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={formatAxis}
              />
              <YAxis
                type="category"
                dataKey="shortName"
                width={72}
                tick={{ fill: 'hsl(215,20%,55%)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                {...tooltipStyle}
                formatter={(v: any) => format(Number(v || 0))}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.categoryName ?? _}
              />
              <Bar dataKey="amount" name="Spent" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}

        {categoryBreakdown.length > 0 && (
          <div className="mt-4 divide-y divide-app-border border-t border-app-border">
            {categoryBreakdown.map(cat => (
              <div key={cat.categoryId} className="flex items-center gap-3 px-1 py-3.5">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-sm font-medium text-app-fg truncate">{cat.categoryName}</span>
                    <span className={cn('inline-flex px-1.5 py-0.5 rounded-full text-xs border flex-shrink-0', typeBadge[cat.budgetType])}>
                      {cat.budgetType}
                    </span>
                  </div>
                  <div className="w-full bg-app-muted border border-app-border/10 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="h-1.5 rounded-full transition-all"
                      style={{ width: `${cat.percentage}%`, backgroundColor: typeColors[cat.budgetType] }}
                    />
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-sm font-semibold text-app-fg">{format(cat.amount)}</p>
                  <p className="text-xs text-[hsl(215,20%,35%)]">{cat.percentage.toFixed(1)}%</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div id="driver-insights-trend" className="rounded-2xl border border-app-border bg-app-card p-4 md:p-6 animate-fade-in">
        <h2 className="font-semibold text-app-fg mb-5">12-Month Spending Trend</h2>
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={monthlyTrend} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="label" tick={{ fill: 'hsl(215,20%,45%)', fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis
              width={40}
              tick={{ fill: 'hsl(215,20%,45%)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatAxis}
            />
            <Tooltip {...tooltipStyle} formatter={(v: any) => format(Number(v || 0))} />
            <Legend iconType="circle" iconSize={8} formatter={v => <span className="text-app-muted text-xs">{v}</span>} />
            <Line type="monotone" dataKey="need" name="Need" stroke="#38bdf8" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="want" name="Want" stroke="#fbbf24" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="saving" name="Saving" stroke="#4ade80" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
