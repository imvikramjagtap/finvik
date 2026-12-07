#!/usr/bin/env node
/**
 * Fetch Xenova/all-MiniLM-L6-v2 (quantized) and copy ONNX Runtime WASM
 * into public/ so the PWA can self-host them.
 *
 * The committed src/lib/ai/asset-manifest.json is the source of truth for
 * expected sizes + SHA-256. This script verifies against it and fails the
 * build on mismatch. It does not rewrite that file.
 *
 * Why build-time fetch instead of committing binaries: ~50 MB required
 * download (model + asyncify ORT) would bloat git next to tesseract.
 */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, copyFile, writeFile, readFile, access, stat, rename, unlink } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const MANIFEST_SRC = join(root, 'src', 'lib', 'ai', 'asset-manifest.json');
const MANIFEST_PUBLIC = join(root, 'public', 'models', 'manifest.json');
const PUBLIC_ROOT = join(root, 'public');

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function fileSize(path) {
  return (await stat(path)).size;
}

async function sha256File(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

async function assertIntegrity(path, expected, label) {
  const actualBytes = await fileSize(path);
  if (actualBytes !== expected.bytes) {
    throw new Error(
      `Size mismatch for ${label}: expected ${expected.bytes} bytes, got ${actualBytes}`
    );
  }
  if (expected.sha256) {
    const actualSha = await sha256File(path);
    if (actualSha !== expected.sha256) {
      throw new Error(
        `SHA-256 mismatch for ${label}: expected ${expected.sha256}, got ${actualSha}`
      );
    }
  }
  return actualBytes;
}

async function download(url, dest, expected) {
  if (await exists(dest)) {
    try {
      await assertIntegrity(dest, expected, dest);
      return expected.bytes;
    } catch {
      console.warn(`\n  stale/incomplete ${relative(root, dest)} — re-fetching`);
      await unlink(dest);
    }
  }

  await mkdir(dirname(dest), { recursive: true });
  const tmp = `${dest}.tmp`;
  if (await exists(tmp)) await unlink(tmp);

  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download ${url}: ${res.status} ${res.statusText}`);
  }

  try {
    await pipeline(res.body, createWriteStream(tmp));
    await assertIntegrity(tmp, expected, url);
    await rename(tmp, dest);
  } catch (err) {
    if (await exists(tmp)) await unlink(tmp);
    throw err;
  }

  return expected.bytes;
}

async function copyOrt(src, dest, expected) {
  if (!(await exists(src))) {
    throw new Error(`Missing ORT file in node_modules: ${src}`);
  }
  await mkdir(dirname(dest), { recursive: true });
  const tmp = `${dest}.tmp`;
  if (await exists(tmp)) await unlink(tmp);
  await copyFile(src, tmp);
  try {
    await assertIntegrity(tmp, expected, dest);
    await rename(tmp, dest);
  } catch (err) {
    if (await exists(tmp)) await unlink(tmp);
    throw err;
  }
  return expected.bytes;
}

function publicPathToFs(urlPath) {
  if (!urlPath.startsWith('/')) {
    throw new Error(`Expected absolute public path, got ${urlPath}`);
  }
  return join(PUBLIC_ROOT, urlPath.slice(1));
}

async function main() {
  const raw = await readFile(MANIFEST_SRC, 'utf8');
  const expected = JSON.parse(raw);

  if (!expected.modelId || !expected.revision || !Array.isArray(expected.files)) {
    throw new Error(`Invalid expected manifest at ${relative(root, MANIFEST_SRC)}`);
  }

  const hfBase = `https://huggingface.co/${expected.modelId}/resolve/${expected.revision}`;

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
    if (await exists(join(candidate, 'ort-wasm-simd-threaded.asyncify.wasm'))) {
      ortDist = candidate;
      break;
    }
  }
  if (!ortDist) {
    throw new Error('onnxruntime-web not found. Run npm install first.');
  }

  let requiredBytes = 0;

  for (const file of expected.files) {
    const dest = publicPathToFs(file.path);
    process.stdout.write(`${file.kind.padEnd(6)} ${file.path} ... `);

    if (file.kind === 'model') {
      const rel = file.path.replace(`/models/${expected.modelId}/`, '');
      const url = `${hfBase}/${rel}`;
      await download(url, dest, file);
    } else if (file.kind === 'onnx') {
      const name = file.path.replace('/onnx/', '');
      await copyOrt(join(ortDist, name), dest, file);
    } else {
      throw new Error(`Unknown asset kind: ${file.kind}`);
    }

    if (file.required !== false) requiredBytes += file.bytes;
    console.log(`${file.bytes} bytes (ok)`);
  }

  if (requiredBytes !== expected.totalBytes) {
    throw new Error(
      `Manifest totalBytes ${expected.totalBytes} does not match sum of required files ${requiredBytes}`
    );
  }

  // Publish the verified expected manifest for the deployed site; do not rewrite src.
  await mkdir(dirname(MANIFEST_PUBLIC), { recursive: true });
  await writeFile(MANIFEST_PUBLIC, `${JSON.stringify(expected, null, 2)}\n`);

  console.log(
    `\nVerified ${expected.modelId}@${String(expected.revision).slice(0, 12)} — ` +
      `download ${(expected.totalBytes / (1024 * 1024)).toFixed(1)} MB ` +
      `(${expected.totalBytes} bytes)`
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
