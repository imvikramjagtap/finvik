/** WebLLM prebuilt model id (q4f16_1). */
export const ASK_MODEL_ID = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';

/**
 * Verified one-time download size for Qwen2.5-0.5B-Instruct-q4f16_1-MLC:
 * Hugging Face weight/tokenizer files (289,690,816) + WebLLM model lib wasm (5,742,843).
 * Self-hosting on Vercel is impractical (Hobby static upload limit 100 MB).
 */
export const ASK_DOWNLOAD_BYTES = 289_690_816 + 5_742_843;

/** Rough free memory guidance shown before download (~1 GB). */
export const ASK_MEMORY_HINT_GB = 1;

export const ASK_CACHE_NAME = 'ask-finvik';
