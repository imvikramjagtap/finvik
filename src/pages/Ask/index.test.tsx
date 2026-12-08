import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { AskStatus } from '@/lib/ask/types';

const stopGeneration = vi.fn();
const enable = vi.fn(async () => undefined);
const recoverEngine = vi.fn(async () => undefined);
const subscribe = vi.fn();
let mockStatus: AskStatus = { state: 'ready' };
let statusListener: ((status: AskStatus) => void) | null = null;
let streamImpl: () => AsyncGenerator<string> = async function* () {
  yield 'You spent ₹700.';
};

vi.mock('@/lib/ask/preference', () => ({
  getAskFinvikEnabled: () => true,
}));

vi.mock('@/lib/ask/client', () => ({
  getAskFinvikClient: () => ({
    getStatus: () => mockStatus,
    subscribe: (listener: (status: AskStatus) => void) => {
      statusListener = listener;
      subscribe(listener);
      listener(mockStatus);
      return () => {
        statusListener = null;
      };
    },
    enable,
    recoverEngine,
    stopGeneration,
    chatStream: async function* () {
      yield* streamImpl();
    },
  }),
}));

import AskPage from './index';
import { useAppStore } from '@/store/useAppStore';
import { toLocalDateString } from '@/lib/date';

function renderAsk() {
  return render(
    <MemoryRouter>
      <AskPage />
    </MemoryRouter>
  );
}

describe('AskPage', () => {
  beforeEach(() => {
    localStorage.clear();
    statusListener = null;
    mockStatus = { state: 'ready' };
    stopGeneration.mockClear();
    enable.mockClear();
    recoverEngine.mockClear();
    subscribe.mockClear();
    streamImpl = async function* () {
      yield 'You spent ₹700.';
    };
    useAppStore.setState({
      privateMode: false,
      expenses: [
        {
          id: '1',
          date: toLocalDateString(),
          description: 'Lunch',
          amount: 700,
          categoryId: 'food',
          paymentModeId: 'cash',
          createdAt: `${toLocalDateString()}T00:00:00.000Z`,
          merchant: 'Cafe',
        },
      ],
      categories: [{ id: 'food', name: 'Food', budgetType: 'Need' }],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('masks amounts in existing turns when private mode turns on', async () => {
    const user = userEvent.setup();
    renderAsk();
    await waitFor(() => expect(statusListener).toBeTruthy());

    const input = screen.getByPlaceholderText(/ask about your spending/i);
    await user.click(input);
    await user.paste('How much on food?');
    await user.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByTestId('ask-assistant-turn').textContent).toMatch(/₹700/);
    });

    await act(async () => {
      useAppStore.setState({ privateMode: true });
    });

    expect(screen.getByTestId('ask-assistant-turn').textContent).toContain('••••');
    expect(screen.getByTestId('ask-assistant-turn').textContent).not.toContain('700');
  });

  it('stops generation on unmount', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });
    streamImpl = async function* () {
      yield 'partial';
      await gate;
      yield ' more';
    };

    const user = userEvent.setup();
    const { unmount } = renderAsk();
    await waitFor(() => expect(statusListener).toBeTruthy());
    const input = screen.getByPlaceholderText(/ask about your spending/i);
    await user.click(input);
    await user.paste('Hi there');
    await user.click(screen.getByRole('button', { name: /send/i }));
    await waitFor(() => {
      expect(screen.getByTestId('ask-assistant-turn').textContent).toMatch(/partial/);
    });

    unmount();
    expect(stopGeneration).toHaveBeenCalled();
    release?.();
  });

  it('exposes a polite live region for the chat log', async () => {
    renderAsk();
    await waitFor(() => expect(statusListener).toBeTruthy());
    const log = screen.getByRole('log');
    expect(log).toHaveAttribute('aria-live', 'polite');
  });

  it('shows a friendly recoverable message instead of raw GPU errors', async () => {
    streamImpl = async function* () {
      yield '';
      throw new Error('The current Object has already been disposed');
    };

    const user = userEvent.setup();
    renderAsk();
    await waitFor(() => expect(statusListener).toBeTruthy());
    const input = screen.getByPlaceholderText(/ask about your spending/i);
    await user.click(input);
    await user.paste('How much?');
    await user.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      const turn = screen.getByTestId('ask-assistant-turn');
      expect(turn.textContent).toMatch(/GPU connection/i);
      expect(turn.textContent).not.toMatch(/already been disposed/i);
    });
    expect(screen.getByRole('button', { name: /retry \/ reload model/i })).toBeTruthy();
  });
});
