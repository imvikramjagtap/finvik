import { describe, expect, it } from 'vitest';
import {
  ASK_DEVICE_LOST_MESSAGE,
  errorText,
  formatAskFailureMessage,
  isDeviceLostOrDisposedError,
} from './recovery';

describe('isDeviceLostOrDisposedError', () => {
  it('matches mapAsync / external Instance reference AbortError', () => {
    const err = new DOMException(
      "Failed to execute 'mapAsync' on 'GPUBuffer': A valid external Instance reference no longer exists",
      'AbortError'
    );
    expect(isDeviceLostOrDisposedError(err)).toBe(true);
  });

  it('matches disposed object errors', () => {
    expect(
      isDeviceLostOrDisposedError(new Error('The current Object has already been disposed'))
    ).toBe(true);
  });

  it('matches GPUDevice.lost style messages', () => {
    expect(isDeviceLostOrDisposedError(new Error('GPUDevice.lost: Device was lost'))).toBe(
      true
    );
    expect(isDeviceLostOrDisposedError('WebGPU device lost')).toBe(true);
  });

  it('matches AbortError name with mapAsync message on plain Error', () => {
    const err = new Error("Failed to execute 'mapAsync' on 'GPUBuffer'");
    err.name = 'AbortError';
    expect(isDeviceLostOrDisposedError(err)).toBe(true);
  });

  it('rejects bare GPUBuffer / mapAsync without AbortError (e.g. OOM validation)', () => {
    expect(isDeviceLostOrDisposedError(new Error('GPUBuffer allocation failed'))).toBe(false);
    expect(isDeviceLostOrDisposedError(new Error('mapAsync rejected: OOM'))).toBe(false);
  });

  it('rejects unrelated failures', () => {
    expect(isDeviceLostOrDisposedError(new Error('Ask finvik is not ready.'))).toBe(false);
    expect(isDeviceLostOrDisposedError(new Error('Network request failed'))).toBe(false);
    expect(isDeviceLostOrDisposedError(null)).toBe(false);
  });
});

describe('formatAskFailureMessage', () => {
  it('returns the friendly device-lost copy for GPU failures', () => {
    expect(
      formatAskFailureMessage(
        new Error('The current Object has already been disposed')
      )
    ).toBe(ASK_DEVICE_LOST_MESSAGE);
  });

  it('keeps other error text', () => {
    expect(formatAskFailureMessage(new Error('quota exceeded'))).toBe('quota exceeded');
    expect(errorText(new DOMException('boom', 'AbortError'))).toContain('AbortError');
  });
});
