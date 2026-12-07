import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAppStore } from '@/store/useAppStore';
import { DEFAULT_CATEGORIES, DEFAULT_PAYMENT_MODES, DEFAULT_SETTINGS } from '@/lib/storage';

const enrichDeferred: {
  promise: Promise<unknown>;
  resolve: (value: unknown) => void;
} = {
  promise: Promise.resolve(null),
  resolve: () => undefined,
};

vi.mock('@/lib/ai/client', () => ({
  getOnDeviceAiClient: () => ({
    getStatus: () => ({ state: 'ready' }),
    subscribe: () => () => undefined,
    enable: async () => undefined,
    cancel: async () => undefined,
    remove: async () => undefined,
    embed: async () => [],
  }),
}));

vi.mock('@/lib/smart-merchant', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/smart-merchant')>();
  return {
    ...actual,
    enrichSmsMerchant: vi.fn(() => enrichDeferred.promise),
  };
});

import { QuickAddExpense } from './QuickAddExpense';
import { enrichSmsMerchant } from '@/lib/smart-merchant';

const HARD_SMS =
  'SBI: INR 420.00 debited from A/c X1234 on 05-12-26. UPI Ref 998877665544. Info: P2M/ZOMATO*ORDER.';

async function openPasteAndFill(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.click(screen.getByRole('button', { name: /paste sms/i }));
  const box = screen.getByPlaceholderText(/or paste the sms here/i);
  fireEvent.change(box, { target: { value: text } });
  await user.click(screen.getByRole('button', { name: /prefill expense/i }));
}

describe('QuickAddExpense AI merchant race', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('myfintech_on_device_ai', 'true');
    enrichDeferred.promise = new Promise(resolve => {
      enrichDeferred.resolve = resolve;
    });
    useAppStore.setState({
      expenses: [
        {
          id: 'e1',
          date: '2026-11-01',
          description: 'Zomato',
          amount: 200,
          categoryId: 'cat_6',
          paymentModeId: 'pm_1',
          createdAt: '2026-11-01T10:00:00.000Z',
          merchant: 'Zomato',
        },
      ],
      categories: DEFAULT_CATEGORIES,
      paymentModes: DEFAULT_PAYMENT_MODES,
      settings: DEFAULT_SETTINGS,
      privateMode: false,
      quickAddOpen: false,
      theme: 'dark',
      onboarded: true,
    });
  });

  afterEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('ignores a late AI merchant after the user edits the description', async () => {
    const user = userEvent.setup();
    render(<QuickAddExpense />);

    await openPasteAndFill(user, HARD_SMS);
    await waitFor(() => {
      expect(screen.getByText(/review & edit before saving/i)).toBeTruthy();
    });

    // Description starts empty when rules miss the merchant; notes is the other textbox.
    const textboxes = screen.getAllByRole('textbox');
    const descInput = textboxes[0]!;
    await user.type(descInput, 'My custom note');
    expect(screen.queryByText(/^suggested$/i)).toBeNull();

    await waitFor(() => {
      expect(enrichSmsMerchant).toHaveBeenCalled();
    });

    enrichDeferred.resolve({
      kind: 'expense',
      amount: 420,
      merchant: 'Zomato',
      date: '2026-12-05',
      paymentMode: 'UPI',
      accountLast4: '1234',
      raw: HARD_SMS,
      confidence: 0.9,
      merchantFromAi: true,
    });

    await Promise.resolve();
    await waitFor(() => {
      expect(screen.getByDisplayValue('My custom note')).toBeTruthy();
    });
    expect(screen.queryByText(/^suggested$/i)).toBeNull();
  });
});
