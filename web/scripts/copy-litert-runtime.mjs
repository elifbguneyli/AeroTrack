// Self-hosts the LiteRT-LM WASM runtime (ADR-0014 §1). Run after `vite build`. Fails closed.
//
//   node scripts/copy-litert-runtime.mjs               copy node_modules/@litert-lm/core/wasm/* -> dist/litert/<version>/
//                                                      after checking package-lock and every file against the lock
//   node scripts/copy-litert-runtime.mjs --verify-dist re-hash dist/litert/<version>/ against the lock (CI)
//   node scripts/copy-litert-runtime.mjs --write-lock  regenerate the lock from the installed files (human-run, reviewed PR only)
//
// Chain of trust: npm ci checks the tarball against package-lock `integrity`; this script checks package-lock against
// the committed lock and every extracted file (size + SHA-256); --verify-dist re-checks the built output.
// It never downloads anything: if the files are missing from node_modules it stops.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PACKAGE = '@litert-lm/core';
export const LOCK_PATH = 'src/ai/litert-runtime.lock.json';
const HEX64 = /^[0-9a-f]{64}$/;
const SAFE_PATH = /^wasm\/[A-Za-z0-9_.-]+\.(js|wasm)$/;

export function sha256File(path) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(path).on('data', (c) => h.update(c)).on('error', reject).on('end', () => resolve(h.digest('hex')));
  });
}

/** Strict lock validation: exact keys, safe relative paths (no traversal), sizes and hex digests. */
export function validateLock(lock) {
  if (!lock || typeof lock !== 'object' || Array.isArray(lock)) throw new Error('lock must be an object');
  if (Object.keys(lock).sort().join(',') !== 'files,package,tarballIntegrity,version') throw new Error('lock must have exactly package, version, tarballIntegrity, files');
  if (lock.package !== PACKAGE) throw new Error(`lock package must be ${PACKAGE}`);
  if (typeof lock.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(lock.version)) throw new Error('lock version must be x.y.z');
  if (typeof lock.tarballIntegrity !== 'string' || !lock.tarballIntegrity.startsWith('sha512-')) throw new Error('lock tarballIntegrity must be sha512-…');
  if (!Array.isArray(lock.files) || lock.files.length === 0) throw new Error('lock files must be a non-empty array');
  const seen = new Set();
  for (const f of lock.files) {
    if (!f || Object.keys(f).sort().join(',') !== 'bytes,path,sha256') throw new Error('each lock file needs exactly path, bytes, sha256');
    if (typeof f.path !== 'string' || !SAFE_PATH.test(f.path)) throw new Error(`unsafe lock path: ${String(f.path)}`);
    if (!Number.isInteger(f.bytes) || f.bytes <= 0) throw new Error(`bad size for ${f.path}`);
    if (typeof f.sha256 !== 'string' || !HEX64.test(f.sha256)) throw new Error(`bad sha256 for ${f.path}`);
    if (seen.has(f.path)) throw new Error(`duplicate lock path: ${f.path}`);
    seen.add(f.path);
  }
  return lock;
}

/** package-lock.json must resolve the same version and tarball integrity the runtime lock was made from. */
export function checkPackageLock(lock, packageLock) {
  const entry = packageLock?.packages?.[`node_modules/${PACKAGE}`];
  if (!entry) throw new Error(`${PACKAGE} is missing from package-lock.json`);
  if (entry.version !== lock.version) throw new Error(`package-lock has ${PACKAGE}@${entry.version}, runtime lock has ${lock.version}`);
  if (entry.integrity !== lock.tarballIntegrity) throw new Error(`package-lock integrity for ${PACKAGE} differs from the runtime lock`);
}

/** Checks every lock entry in `dir` (size, then SHA-256). Returns a list of problems (empty = all match). */
export async function verifyDir(lock, dir) {
  const problems = [];
  for (const f of lock.files) {
    const path = join(dir, f.path.slice('wasm/'.length));
    if (!existsSync(path)) {
      problems.push(`${f.path}: missing`);
      continue;
    }
    const bytes = statSync(path).size;
    if (bytes !== f.bytes) {
      problems.push(`${f.path}: ${bytes} bytes, lock says ${f.bytes}`);
      continue;
    }
    const sha = await sha256File(path);
    if (sha !== f.sha256) problems.push(`${f.path}: sha256 ${sha} does not match the lock`);
  }
  const expected = new Set(lock.files.map((f) => f.path.slice('wasm/'.length)));
  if (existsSync(dir)) for (const name of readdirSync(dir)) if (!expected.has(name)) problems.push(`${name}: not in the lock`);
  return problems;
}

/**
 * Copies the locked files from node_modules into a temporary folder, verifies the copies, and only then renames
 * the folder to dist/litert/<version>/. On any problem it throws and leaves no partial output.
 */
export async function copyRuntime({ root = webRoot, lock, packageLock }) {
  validateLock(lock);
  checkPackageLock(lock, packageLock);
  const src = join(root, 'node_modules', PACKAGE, 'wasm');
  const missing = lock.files.filter((f) => !existsSync(join(src, f.path.slice('wasm/'.length))));
  if (missing.length) {
    throw new Error(`LiteRT runtime files are not installed (${missing.map((f) => f.path).join(', ')}). Run npm ci; this script never downloads from a CDN.`);
  }
  const dist = join(root, 'dist');
  if (!existsSync(dist)) throw new Error('dist/ does not exist; run vite build first');
  const parent = join(dist, 'litert');
  const target = join(parent, lock.version);
  const tmp = join(parent, `.tmp-${lock.version}-${process.pid}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  try {
    for (const f of lock.files) {
      const name = f.path.slice('wasm/'.length);
      copyFileSync(join(src, name), join(tmp, name));
    }
    const problems = await verifyDir(lock, tmp);
    if (problems.length) throw new Error(`LiteRT runtime does not match ${LOCK_PATH}:\n  ${problems.join('\n  ')}`);
    rmSync(target, { recursive: true, force: true });
    renameSync(tmp, target);
  } catch (error) {
    rmSync(tmp, { recursive: true, force: true });
    if (existsSync(parent) && readdirSync(parent).length === 0) rmSync(parent, { recursive: true, force: true });
    throw error;
  }
  return { target, files: lock.files.length, bytes: lock.files.reduce((n, f) => n + f.bytes, 0) };
}

/** Builds a lock from the installed package (human-run; the result is reviewed in a PR). */
export async function buildLock({ root = webRoot, packageLock }) {
  const entry = packageLock?.packages?.[`node_modules/${PACKAGE}`];
  if (!entry?.version || !entry.integrity) throw new Error(`${PACKAGE} is missing from package-lock.json`);
  const src = join(root, 'node_modules', PACKAGE, 'wasm');
  if (!existsSync(src)) throw new Error(`${src} does not exist; run npm ci`);
  const installed = JSON.parse(readFileSync(join(root, 'node_modules', PACKAGE, 'package.json'), 'utf8')).version;
  if (installed !== entry.version) throw new Error(`installed ${PACKAGE}@${installed} differs from package-lock ${entry.version}`);
  const files = [];
  for (const name of readdirSync(src).filter((n) => /\.(js|wasm)$/.test(n)).sort()) {
    const path = join(src, name);
    files.push({ path: `wasm/${name}`, bytes: statSync(path).size, sha256: await sha256File(path) });
  }
  return validateLock({ package: PACKAGE, version: entry.version, tarballIntegrity: entry.integrity, files });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mode = process.argv[2] ?? '';
  const readJson = (p) => JSON.parse(readFileSync(join(webRoot, p), 'utf8'));
  try {
    if (mode === '--write-lock') {
      const lock = await buildLock({ packageLock: readJson('package-lock.json') });
      writeFileSync(join(webRoot, LOCK_PATH), JSON.stringify(lock, null, 2) + '\n');
      console.log(`${LOCK_PATH} written (${lock.files.length} files). Review it in a PR.`);
    } else if (mode === '--verify-dist') {
      const lock = validateLock(readJson(LOCK_PATH));
      const dir = join(webRoot, 'dist', 'litert', lock.version);
      const problems = existsSync(dir) ? await verifyDir(lock, dir) : [`${dir} is missing`];
      if (problems.length) throw new Error(`dist/litert does not match the lock:\n  ${problems.join('\n  ')}`);
      console.log(`dist/litert/${lock.version} matches the lock (${lock.files.length} files)`);
    } else if (mode === '') {
      const r = await copyRuntime({ lock: readJson(LOCK_PATH), packageLock: readJson('package-lock.json') });
      console.log(`LiteRT runtime self-hosted: ${r.files} files, ${r.bytes} bytes verified -> dist/litert/${readJson(LOCK_PATH).version}/`);
    } else {
      throw new Error(`unknown option ${mode}`);
    }
  } catch (e) {
    console.error(`copy-litert-runtime FAILED: ${e.message}`);
    process.exit(1);
  }
}
