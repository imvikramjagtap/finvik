import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { AskStatus } from '@/lib/ask/types';

const subscribe = vi.fn();
const enable = vi.fn(async () => {
  localStorage.setItem('myfintech_ask_finvik', 'true');
});
const cancel = vi.fn(async () => undefined);
const remove = vi.fn(async () => undefined);
const getStatus = vi.fn((): AskStatus => ({ state: 'off' }));

let statusListener: ((status: AskStatus) => void) | null = null;

vi.mock('@/lib/ask/support', () => ({
  getAskUnsupportedReason: () => null,
  isAskSupported: () => true,
  canUseWebGpu: async () => true,
}));

vi.mock('@/lib/ask/client', () => ({
  getAskFinvikClient: () => ({
    getStatus,
    subscribe: (listener: (status: AskStatus) => void) => {
      statusListener = listener;
      subscribe(listener);
      listener(getStatus());
      return () => {
        statusListener = null;
      };
    },
    enable,
    cancel,
    remove,
  }),
}));

vi.mock('@/lib/ask/paths', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ask/paths')>('@/lib/ask/paths');
  return actual;
});

import AskFinvikSection from './AskFinvikSection';

async function flushEffects() {
  await act(async () => {
    await Promise.resolve();
  });
}

function renderSection() {
  return render(
    <MemoryRouter>
      <AskFinvikSection />
    </MemoryRouter>
  );
}

describe('AskFinvikSection', () => {
  beforeEach(() => {
    localStorage.clear();
    statusListener = null;
    subscribe.mockClear();
    enable.mockClear();
    cancel.mockClear();
    remove.mockClear();
    getStatus.mockReturnValue({ state: 'off' });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the toggle off by default', () => {
    renderSection();
    const toggle = screen.getByRole('switch', { name: /enable ask finvik/i });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(enable).not.toHaveBeenCalled();
  });

  it('shows download size, WebGPU note, and Hugging Face disclosure when enabled', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('switch', { name: /enable ask finvik/i }));

    expect(await screen.findByText(/hugging face/i)).toBeInTheDocument();
    expect(screen.getByText(/webgpu/i)).toBeInTheDocument();
    expect(screen.getByText(/282 MB/)).toBeInTheDocument();
    await waitFor(() => expect(enable).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem('myfintech_ask_finvik')).toBe('true');
    expect(localStorage.getItem('myfintech_on_device_ai')).toBeNull();
  });

  it('shows ready and open link', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('switch', { name: /enable ask finvik/i }));
    await waitFor(() => expect(statusListener).toBeTruthy());
    await act(async () => {
      statusListener?.({ state: 'ready' });
    });
    expect(await screen.findByText(/^ready$/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open ask finvik/i })).toHaveAttribute('href', '/ask');
    await user.click(screen.getByRole('button', { name: /remove model/i }));
    await flushEffects();
    expect(remove).toHaveBeenCalled();
  });
});
