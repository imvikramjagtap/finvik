import type { Expense, WeekSummary } from '@/types';
import { toLocalDateString } from '@/lib/date';

function getWeeksInMonth(year: number, month: number): { start: Date; end: Date }[] {
  const weeks: { start: Date; end: Date }[] = [];
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);

  const current = new Date(firstDay);
  while (current <= lastDay) {
    const weekStart = new Date(current);
    const daysUntilEndOfWeek = 6 - current.getDay();
    const weekEnd = new Date(current);
    weekEnd.setDate(weekEnd.getDate() + daysUntilEndOfWeek);
    if (weekEnd > lastDay) weekEnd.setTime(lastDay.getTime());

    weeks.push({ start: weekStart, end: weekEnd });
    current.setDate(weekEnd.getDate() + 1);
  }
  return weeks;
}

function toDateStr(d: Date): string {
  return toLocalDateString(d);
}

function dateLabel(start: Date, end: Date): string {
  const s = start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const e = end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `${s} – ${e}`;
}

export function calcWeeklySummaries(
  expenses: Expense[],
  month: string, // 'YYYY-MM'
  weeklyLimit: number
): WeekSummary[] {
  const [year, m] = month.split('-').map(Number);
  const weeks = getWeeksInMonth(year, m);

  return weeks.map((w, idx) => {
    const startStr = toDateStr(w.start);
    const endStr = toDateStr(w.end);
    const weekExpenses = expenses.filter(e => e.date >= startStr && e.date <= endStr);
    const spent = weekExpenses.reduce((acc, e) => acc + e.amount, 0);
    const percentage = weeklyLimit > 0 ? (spent / weeklyLimit) * 100 : 0;
    return {
      week: idx + 1,
      label: dateLabel(w.start, w.end),
      startDate: startStr,
      endDate: endStr,
      spent,
      limit: weeklyLimit,
      percentage,
      isOverspent: spent > weeklyLimit,
    };
  });
}

