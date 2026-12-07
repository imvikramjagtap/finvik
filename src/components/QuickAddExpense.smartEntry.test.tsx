import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QuickAddExpense } from './QuickAddExpense';
import { useAppStore } from '@/store/useAppStore';
import { DEFAULT_CATEGORIES, DEFAULT_PAYMENT_MODES, DEFAULT_SETTINGS } from '@/lib/storage';

const SYNTHETIC_SMS =
  'HDFC Bank: Rs.450.00 debited from a/c XX4321 on 05-12-26 to VPA foodhub@okhdfcbank. Avl bal Rs.25,430.12';

const CREDIT_SMS =
  'HDFC Bank: Rs.5,000.00 credited to a/c XX4321 on 05-12-26 by NEFT from ACME CORP. Avl bal Rs.30,430.12';

async function openPasteAndFill(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.click(screen.getByRole('button', { name: /paste sms/i }));
  const box = screen.getByPlaceholderText(/or paste the sms here/i);
  fireEvent.change(box, { target: { value: text } });
  await user.click(screen.getByRole('button', { name: /prefill expense/i }));
}

describe('QuickAddExpense smart entry', () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({
      expenses: [],
      categories: DEFAULT_CATEGORIES,
      paymentModes: DEFAULT_PAYMENT_MODES,
      settings: DEFAULT_SETTINGS,
      privateMode: false,
      quickAddOpen: false,
      theme: 'dark',
      onboarded: true,
    });
  });

  it('shows Paste SMS and Scan receipt on the amount step and prefills a debit SMS', async () => {
    const user = userEvent.setup();
    render(<QuickAddExpense />);

    expect(screen.getByRole('button', { name: /paste sms/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /scan receipt/i })).toBeTruthy();
    await openPasteAndFill(user, SYNTHETIC_SMS);

    await waitFor(() => {
      expect(screen.getByText(/review & edit before saving/i)).toBeTruthy();
    });

    expect(screen.getByDisplayValue('450')).toBeTruthy();
    expect(screen.getByText(/auto-filled/i)).toBeTruthy();
  });

  it('politely rejects credit SMS', async () => {
    const user = userEvent.setup();
    render(<QuickAddExpense />);

    await openPasteAndFill(user, CREDIT_SMS);

    expect(
      await screen.findByText(/looks like money received; finvik only tracks expenses/i)
    ).toBeTruthy();
  });

  it('masks amount input and preview when private mode is on', async () => {
    useAppStore.setState({ privateMode: true });
    const user = userEvent.setup();
    render(<QuickAddExpense />);

    await openPasteAndFill(user, SYNTHETIC_SMS);

    await waitFor(() => {
      expect(screen.getByText(/review & edit before saving/i)).toBeTruthy();
    });

    const privateAmount = screen.getByTestId('smart-entry-amount-private');
    expect(privateAmount).toBeTruthy();
    expect(privateAmount.textContent).toContain('••••••');
    expect(privateAmount.textContent).toMatch(/private mode active/i);
    expect(screen.queryByDisplayValue('450')).toBeNull();
    expect(screen.getAllByText(/••••/).length).toBeGreaterThanOrEqual(2);
  });

  it('with AI off, keyword SMS prefills category immediately without Suggested UI', async () => {
    localStorage.removeItem('myfintech_on_device_ai');
    const user = userEvent.setup();
    render(<QuickAddExpense />);

    const swiggySms =
      'HDFC Bank: Rs.320.00 debited from a/c XX4321 on 05-12-26 to VPA swiggy@okhdfcbank. Avl bal Rs.25,430.12';
    await openPasteAndFill(user, swiggySms);

    await waitFor(() => {
      expect(screen.getByText(/review & edit before saving/i)).toBeTruthy();
    });

    const categorySelect = screen.getByDisplayValue(/dining out/i);
    expect(categorySelect).toBeTruthy();
    expect(screen.queryByText(/^suggested$/i)).toBeNull();
  });

  it('with AI off, manual category step does not preselect or show Suggested', async () => {
    localStorage.removeItem('myfintech_on_device_ai');
    const user = userEvent.setup();
    render(<QuickAddExpense />);

    await user.type(screen.getByPlaceholderText(/0/), '100');
    await user.click(screen.getByRole('button', { name: /continue/i }));
    await user.type(screen.getByPlaceholderText(/e\.g\. groceries/i), 'Swiggy lunch');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    expect(await screen.findByText(/which category does it fit/i)).toBeTruthy();
    expect(screen.queryByText(/^suggested$/i)).toBeNull();
    const selected = document.querySelector('.bg-violet-600');
    expect(selected).toBeNull();
  });
});
