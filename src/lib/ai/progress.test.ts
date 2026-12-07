import { describe, expect, it } from 'vitest';
import {
  createDownloadAggregator,
  createFractionProgress,
  nextLoadPhase,
  requiredDownloadBytes,
} from './progress';

const files = [
  { path: '/models/a/config.json', bytes: 100, required: true },
  { path: '/models/a/onnx/model_quantized.onnx', bytes: 900, required: true },
  { path: '/onnx/ort-wasm-simd-threaded.jsep.wasm', bytes: 1000, required: true },
  { path: '/onnx/ort-wasm-simd-threaded.asyncify.wasm', bytes: 5000, required: false },
];

describe('requiredDownloadBytes', () => {
  it('sums only required files', () => {
    expect(requiredDownloadBytes(files)).toBe(2000);
  });
});

describe('createDownloadAggregator', () => {
  it('uses manifest sizes as the denominator', () => {
    const agg = createDownloadAggregator(files);
    expect(agg.snapshot()).toEqual({ loaded: 0, total: 2000, progress: 0 });
  });

  it('aggregates across every required file', () => {
    const agg = createDownloadAggregator(files);
    agg.setFileProgress('/models/a/onnx/model_quantized.onnx', 900);
    let snap = agg.snapshot();
    expect(snap.loaded).toBe(900);
    expect(snap.total).toBe(2000);
    expect(snap.progress).toBeCloseTo(45, 5);

    agg.setFileProgress('/onnx/ort-wasm-simd-threaded.jsep.wasm', 500);
    snap = agg.snapshot();
    expect(snap.loaded).toBe(1400);
    expect(snap.progress).toBeCloseTo(70, 5);
  });

  it('counts already-complete files as done', () => {
    const agg = createDownloadAggregator(files);
    agg.markFileComplete('/models/a/config.json');
    agg.markFileComplete('model_quantized.onnx');
    const snap = agg.snapshot();
    expect(snap.loaded).toBe(1000);
    expect(snap.progress).toBeCloseTo(50, 5);
  });

  it('never lets progress go backwards', () => {
    const agg = createDownloadAggregator(files);
    agg.setFileProgress('model_quantized.onnx', 900);
    const high = agg.snapshot().progress;
    agg.setFileProgress('model_quantized.onnx', 100);
    expect(agg.snapshot().progress).toBe(high);
  });

  it('caps per-file loaded at the manifest size', () => {
    const agg = createDownloadAggregator(files);
    agg.setFileProgress('config.json', 9999);
    expect(agg.snapshot().loaded).toBe(100);
  });

  it('reaches full total only when every required file is done', () => {
    const agg = createDownloadAggregator(files);
    agg.markFileComplete('config.json');
    agg.markFileComplete('model_quantized.onnx');
    expect(agg.snapshot().progress).toBeLessThan(100);
    agg.markFileComplete('ort-wasm-simd-threaded.jsep.wasm');
    const snap = agg.snapshot();
    expect(snap.loaded).toBe(2000);
    expect(snap.progress).toBe(100);
  });
});

describe('createFractionProgress', () => {
  it('maps a 0–1 fraction onto a fixed byte total without going backwards', () => {
    const frac = createFractionProgress(1000);
    expect(frac.fromFraction(0.25)).toEqual({ loaded: 250, total: 1000, progress: 25 });
    expect(frac.fromFraction(0.1).progress).toBe(25);
    expect(frac.fromFraction(1)).toEqual({ loaded: 1000, total: 1000, progress: 100 });
  });
});

describe('nextLoadPhase', () => {
  it('stays downloading until bytes are done', () => {
    expect(nextLoadPhase({ bytesDone: false, sessionReady: false })).toBe('downloading');
  });

  it('moves to preparing after bytes arrive and before the session is ready', () => {
    expect(nextLoadPhase({ bytesDone: true, sessionReady: false })).toBe('preparing');
  });

  it('becomes ready when the session finishes initialising', () => {
    expect(nextLoadPhase({ bytesDone: true, sessionReady: true })).toBe('ready');
  });
});
