export const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
export const LOCAL_MODEL_PATH = '/models/';
export const ONNX_WASM_PATH = '/onnx/';
export const AI_CACHE_NAME = 'on-device-ai';
export const TRANSFORMERS_CACHE_KEY = 'transformers-cache';

export const ONNX_WASM_FILES = {
  mjs: `${ONNX_WASM_PATH}ort-wasm-simd-threaded.asyncify.mjs`,
  wasm: `${ONNX_WASM_PATH}ort-wasm-simd-threaded.asyncify.wasm`,
} as const;
