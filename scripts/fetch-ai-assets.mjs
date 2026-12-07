#!/usr/bin/env node
/**
 * Fetch Xenova/all-MiniLM-L6-v2 (quantized) and copy ONNX Runtime WASM
 * into public/ so the PWA can self-host them. Writes a measured manifest
 * used by the Settings UI for the real download size.
 *
 * Why build-time fetch instead of committing binaries:
 * the quantized ONNX model (~23 MB) plus ORT asyncify WASM (~26 MB) is ~50 MB.
 * Committing that on top of the existing tesseract assets (~16 MB) would bloat
 * git history for little gain — node_modules already pins ORT, and HF serves
 * the model. CI and Vercel run this before build.
 */
import { createWriteStream } from 'node:fs';
import { mkdir, copyFile, writeFile, access, stat } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
const HF_BASE = `https://huggingface.co/${MODEL_ID}/resolve/main`;
const MODELS_DIR = join(root, 'public', 'models', MODEL_ID);
const ONNX_DIR = join(root, 'public', 'onnx');
const MANIFEST_PUBLIC = join(root, 'public', 'models', 'manifest.json');
const MANIFEST_SRC = join(root, 'src', 'lib', 'ai', 'asset-manifest.json');

const MODEL_FILES = [
  'config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'special_tokens_map.json',
  'vocab.txt',
  'onnx/model_quantized.onnx',
];

// Match worker.ts: Transformers.js v4 defaults to the asyncify ORT build.
const ORT_FILES = [
  'ort-wasm-simd-threaded.asyncify.mjs',
  'ort-wasm-simd-threaded.asyncify.wasm',
];

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function download(url, dest) {
  if (await exists(dest)) {
    const s = await stat(dest);
    if (s.size > 0) return s.size;
  }
  await mkdir(dirname(dest), { recursive: true });
  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download ${url}: ${res.status} ${res.statusText}`);
  }
  await pipeline(res.body, createWriteStream(dest));
  return (await stat(dest)).size;
}

async function main() {
  await mkdir(MODELS_DIR, { recursive: true });
  await mkdir(ONNX_DIR, { recursive: true });

  const files = [];

  for (const rel of MODEL_FILES) {
    const dest = join(MODELS_DIR, rel);
    const url = `${HF_BASE}/${rel}`;
    process.stdout.write(`model  ${rel} ... `);
    const bytes = await download(url, dest);
    console.log(`${bytes} bytes`);
    files.push({
      path: `/models/${MODEL_ID}/${rel}`,
      bytes,
      kind: 'model',
    });
  }

  const ortCandidates = [
    join(root, 'node_modules', 'onnxruntime-web', 'dist'),
    join(
      root,
      'node_modules',
      '@huggingface',
      'transformers',
      'node_modules',
      'onnxruntime-web',
      'dist'
    ),
  ];
  let ortDist = null;
  for (const candidate of ortCandidates) {
    if (await exists(join(candidate, ORT_FILES[0]))) {
      ortDist = candidate;
      break;
    }
  }
  if (!ortDist) {
    throw new Error('onnxruntime-web not found. Run npm install first.');
  }

  for (const name of ORT_FILES) {
    const src = join(ortDist, name);
    const dest = join(ONNX_DIR, name);
    if (!(await exists(src))) {
      throw new Error(`Missing ORT file in node_modules: ${src}`);
    }
    process.stdout.write(`onnx   ${name} ... `);
    await copyFile(src, dest);
    const bytes = (await stat(dest)).size;
    console.log(`${bytes} bytes`);
    files.push({
      path: `/onnx/${name}`,
      bytes,
      kind: 'onnx',
    });
  }

  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  const manifest = {
    modelId: MODEL_ID,
    dtype: 'q8',
    generatedAt: new Date().toISOString(),
    totalBytes,
    files,
  };

  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  await writeFile(MANIFEST_PUBLIC, json);
  await writeFile(MANIFEST_SRC, json);

  console.log(
    `\nManifest total: ${(totalBytes / (1024 * 1024)).toFixed(1)} MB ` +
      `(${totalBytes} bytes) → ${relative(root, MANIFEST_SRC)}`
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
