/** WebLLM model id (q4f16_1). Must match the pinned AppConfig record. */
export const ASK_MODEL_ID = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';

/** Pinned Hugging Face revision for mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC. */
export const ASK_MODEL_REVISION = '32ff081fe7e4dfe4ffb167b94c66fdf11e02b8ad';

/** Pinned commit of mlc-ai/binary-mlc-llm-libs that ships the q4f16_1 wasm. */
export const ASK_MODEL_LIB_REVISION = '146ed9cd4b4062e967b017fd2291f7106b50599f';

export const ASK_MODEL_URL =
  `https://huggingface.co/mlc-ai/${ASK_MODEL_ID}/resolve/${ASK_MODEL_REVISION}/`;

export const ASK_MODEL_LIB_URL =
  `https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/${ASK_MODEL_LIB_REVISION}` +
  '/web-llm-models/v0_2_87/base/Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm';

/**
 * Verified one-time download size for Qwen2.5-0.5B-Instruct-q4f16_1-MLC:
 * Hugging Face weight/tokenizer files (289,690,816) + WebLLM model lib wasm (5,742,843).
 * Self-hosting on Vercel is impractical (Hobby static upload limit 100 MB).
 */
export const ASK_DOWNLOAD_BYTES = 289_690_816 + 5_742_843;

/** Rough free memory guidance shown before download (~1 GB). */
export const ASK_MEMORY_HINT_GB = 1;

export const ASK_CACHE_NAME = 'ask-finvik';

export function getAskAppConfig(): {
  model_list: Array<{
    model: string;
    model_id: string;
    model_lib: string;
    low_resource_required: boolean;
    vram_required_MB: number;
    overrides: { context_window_size: number };
  }>;
} {
  return {
    model_list: [
      {
        model: ASK_MODEL_URL,
        model_id: ASK_MODEL_ID,
        model_lib: ASK_MODEL_LIB_URL,
        low_resource_required: true,
        vram_required_MB: 944.62,
        overrides: { context_window_size: 4096 },
      },
    ],
  };
}
