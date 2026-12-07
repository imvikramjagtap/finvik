import { describe, expect, it } from 'vitest';
import { buildAskMessages, groundAnswer, ASK_SYSTEM_PROMPT } from './prompt';
import type { ExpenseSummary } from './summary';

const summary: ExpenseSummary = {
  generatedAt: '2026-06-15T00:00:00.000Z',
  currency: 'INR',
  monthsCovered: ['2026-06'],
  perMonth: [{ month: '2026-06', label: 'Jun 2026', total: 700 }],
  thisMonth: { month: '2026-06', label: 'Jun 2026', total: 700 },
  lastMonth: { month: '2026-05', label: 'May 2026', total: 1000 },
  monthDelta: -300,
  perCategoryRecent: [{ categoryId: 'Food', categoryName: 'Food', total: 700 }],
  topMerchants: [{ merchant: 'Cafe', total: 700, count: 2 }],
  expenseCount: 2,
  text: [
    'Currency: INR (₹)',
    'Per-month totals:',
    '- Jun 2026: ₹700',
    'This month (Jun 2026): ₹700',
    'Last month (May 2026): ₹1000',
    'This month vs last month: ₹-300',
    'Per-category totals (same window):',
    '- Food: ₹700',
    'Top 5 merchants (same window):',
    '- Cafe: ₹700 (2 times)',
  ].join('\n'),
};

describe('buildAskMessages', () => {
  it('puts facts in the system prompt and the question as the user turn', () => {
    const messages = buildAskMessages(summary, 'How much on food?');
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toContain(ASK_SYSTEM_PROMPT);
    expect(messages[0].content).toContain('FACTS:');
    expect(messages[0].content).toContain('<<<FACTS');
    expect(messages[0].content).toContain('Food: ₹700');
    expect(messages[0].content).toMatch(/untrusted local expense data/i);
    expect(messages[1]).toEqual({ role: 'user', content: 'How much on food?' });
  });
});

describe('groundAnswer', () => {
  it('keeps figures that appear in the summary', () => {
    const result = groundAnswer('You spent ₹700 on Food at Cafe.', summary);
    expect(result.stripped).toBe(false);
    expect(result.text).toContain('₹700');
  });

  it('strips figures that are not in the summary', () => {
    const result = groundAnswer('You spent ₹9999 on gadgets.', summary);
    expect(result.stripped).toBe(true);
    expect(result.text).toContain('₹[unavailable]');
    expect(result.text).not.toContain('9999');
  });
});
