import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AiStatus } from '@/lib/ai/types';

const subscribe = vi.fn();
const enable = vi.fn(async () => {
  localStorage.setItem('myfintech_on_device_ai', 'true');
});
const cancel = vi.fn(async () => undefined);
const remove = vi.fn(async () => undefined);
const getStatus = vi.fn((): AiStatus => ({ state: 'off' }));

let statusListener: ((status: AiStatus) => void) | null = null;

vi.mock('@/lib/ai/support', () => ({
  getAiUnsupportedReason: () => null,
  isAiSupported: () => true,
}));

vi.mock('@/lib/ai/client', () => ({
  getOnDeviceAiClient: () => ({
    getStatus,
    subscribe: (listener: (status: AiStatus) => void) => {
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
    embed: vi.fn(),
  }),
}));

vi.mock('@/lib/ai/asset-manifest.json', () => ({
  default: {
    modelId: 'Xenova/all-MiniLM-L6-v2',
    dtype: 'q8',
    generatedAt: '2026-01-01T00:00:00.000Z',
    totalBytes: 52_316_416,
    files: [],
  },
}));

import OnDeviceAiSection from './OnDeviceAiSection';

async function flushEffects() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('OnDeviceAiSection', () => {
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

  it('renders the toggle off by default and hides download details', () => {
    render(<OnDeviceAiSection />);
    const toggle = screen.getByRole('switch', { name: /use on-device ai/i });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByText(/download size/i)).not.toBeInTheDocument();
    expect(enable).not.toHaveBeenCalled();
  });

  it('turns on, shows size and privacy line, and starts enable()', async () => {
    const user = userEvent.setup();
    render(<OnDeviceAiSection />);

    await user.click(screen.getByRole('switch', { name: /use on-device ai/i }));

    expect(await screen.findByText(/never leaves the device/i)).toBeInTheDocument();
    expect(screen.getByText(/49\.9 MB/)).toBeInTheDocument();

    await waitFor(() => expect(enable).toHaveBeenCalledTimes(1));
    await flushEffects();
    expect(localStorage.getItem('myfintech_on_device_ai')).toBe('true');
  });

  it('shows progress and cancel while downloading', async () => {
    const user = userEvent.setup();
    getStatus.mockReturnValue({ state: 'downloading', progress: 0, loaded: 0, total: 0 });
    render(<OnDeviceAiSection />);
    await user.click(screen.getByRole('switch', { name: /use on-device ai/i }));

    await waitFor(() => expect(statusListener).toBeTruthy());
    await act(async () => {
      statusListener?.({
        state: 'downloading',
        progress: 55,
        loaded: 10_000_000,
        total: 52_316_416,
      });
    });

    expect(await screen.findByText(/downloading model/i)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '55');
    expect(screen.getByText(/9\.5 MB \/ 49\.9 MB/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    await flushEffects();
    expect(cancel).toHaveBeenCalled();
  });

  it('shows preparing state without a misleading 100% after bytes arrive', async () => {
    const user = userEvent.setup();
    render(<OnDeviceAiSection />);
    await user.click(screen.getByRole('switch', { name: /use on-device ai/i }));
    await waitFor(() => expect(statusListener).toBeTruthy());
    await act(async () => {
      statusListener?.({ state: 'loading' });
    });

    expect(await screen.findByText(/preparing model/i)).toBeInTheDocument();
    expect(screen.queryByText(/100%/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
  });

  it('shows ready state and remove action', async () => {
    const user = userEvent.setup();
    render(<OnDeviceAiSection />);
    await user.click(screen.getByRole('switch', { name: /use on-device ai/i }));
    await waitFor(() => expect(statusListener).toBeTruthy());
    await act(async () => {
      statusListener?.({ state: 'ready' });
    });

    expect(await screen.findByText(/^ready$/i)).toBeInTheDocument();
    expect(screen.getByTestId('ai-category-stats')).toHaveTextContent(
      /suggestions accepted:\s*0 of 0/i
    );
    await user.click(screen.getByRole('button', { name: /remove model/i }));
    await flushEffects();
    expect(remove).toHaveBeenCalled();
  });
});
