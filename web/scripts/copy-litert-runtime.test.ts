// @vitest-environment node
/** Build step that self-hosts the LiteRT-LM runtime (ADR-0014 §1): copy, verify against the lock, fail closed. */
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildLock, checkPackageLock, copyRuntime, LOCK_PATH, PACKAGE, validateLock, verifyDir } from './copy-litert-runtime.mjs';

const webRoot = join(import.meta.dirname, '..');
const INTEGRITY = 'sha512-' + 'A'.repeat(86) + '==';
const roots: string[] = [];

/** Synthetic package tree: two tiny "runtime" files, a package-lock entry and an empty dist/. */
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'litert-'));
  roots.push(root);
  const wasm = join(root, 'node_modules', PACKAGE, 'wasm');
  mkdirSync(wasm, { recursive: true });
  writeFileSync(join(wasm, 'litertlm_wasm_internal.js'), '/* synthetic glue */');
  writeFileSync(join(wasm, 'litertlm_wasm_internal.wasm'), Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]));
  writeFileSync(join(root, 'node_modules', PACKAGE, 'package.json'), JSON.stringify({ version: '0.20.0' }));
  mkdirSync(join(root, 'dist'));
  const packageLock = { packages: { [`node_modules/${PACKAGE}`]: { version: '0.20.0', integrity: INTEGRITY } } };
  return { root, wasm, packageLock };
}

afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

describe('copy-litert-runtime', () => {
  it('copies every locked file into dist/litert/<version>/ after verifying it', async () => {
    const { root, packageLock } = fixture();
    const lock = await buildLock({ root, packageLock });
    expect(lock.files.map((f) => f.path)).toEqual(['wasm/litertlm_wasm_internal.js', 'wasm/litertlm_wasm_internal.wasm']);
    const r = await copyRuntime({ root, lock, packageLock });
    expect(r.files).toBe(2);
    const out = join(root, 'dist', 'litert', '0.20.0');
    expect(readdirSync(out).sort()).toEqual(['litertlm_wasm_internal.js', 'litertlm_wasm_internal.wasm']);
    expect(readdirSync(join(root, 'dist', 'litert'))).toEqual(['0.20.0']); // no temp folder left
    expect(await verifyDir(lock, out)).toEqual([]);
  });

  it('fails closed on a tampered file and leaves no partial output', async () => {
    const { root, wasm, packageLock } = fixture();
    const lock = await buildLock({ root, packageLock });
    writeFileSync(join(wasm, 'litertlm_wasm_internal.js'), '/* synthetic glue! */'); // same idea, different bytes
    await expect(copyRuntime({ root, lock, packageLock })).rejects.toThrow(/does not match/);
    expect(existsSync(join(root, 'dist', 'litert'))).toBe(false);
    writeFileSync(join(wasm, 'litertlm_wasm_internal.js'), '/* synthetic gluE */'); // same size, different hash
    await expect(copyRuntime({ root, lock, packageLock })).rejects.toThrow(/sha256 [0-9a-f]{64} does not match/);
    expect(existsSync(join(root, 'dist', 'litert'))).toBe(false);
  });

  it('stops (never downloads) when the runtime is missing from node_modules', async () => {
    const { root, wasm, packageLock } = fixture();
    const lock = await buildLock({ root, packageLock });
    rmSync(wasm, { recursive: true });
    await expect(copyRuntime({ root, lock, packageLock })).rejects.toThrow(/not installed.*never downloads from a CDN/);
  });

  it('rejects a package-lock that differs from the runtime lock (version or tarball integrity)', async () => {
    const { root, packageLock } = fixture();
    const lock = await buildLock({ root, packageLock });
    expect(() => checkPackageLock(lock, { packages: { [`node_modules/${PACKAGE}`]: { version: '0.21.0', integrity: INTEGRITY } } })).toThrow(/0.21.0/);
    expect(() => checkPackageLock(lock, { packages: { [`node_modules/${PACKAGE}`]: { version: '0.20.0', integrity: 'sha512-x' } } })).toThrow(/integrity/);
    expect(() => checkPackageLock(lock, { packages: {} })).toThrow(/missing/);
  });

  it('validates the lock strictly (paths cannot escape wasm/, digests are hex)', () => {
    const good = { package: PACKAGE, version: '0.20.0', tarballIntegrity: INTEGRITY, files: [{ path: 'wasm/a.js', bytes: 1, sha256: 'a'.repeat(64) }] };
    expect(validateLock(good)).toBe(good);
    for (const bad of [
      { ...good, extra: 1 },
      { ...good, package: 'other' },
      { ...good, files: [] },
      { ...good, files: [{ path: 'wasm/../../evil.js', bytes: 1, sha256: 'a'.repeat(64) }] },
      { ...good, files: [{ path: 'dist/a.js', bytes: 1, sha256: 'a'.repeat(64) }] },
      { ...good, files: [{ path: 'wasm/a.js', bytes: 0, sha256: 'a'.repeat(64) }] },
      { ...good, files: [{ path: 'wasm/a.js', bytes: 1, sha256: 'A'.repeat(64) }] },
      { ...good, files: [good.files[0], good.files[0]] },
    ]) expect(() => validateLock(bad)).toThrow();
  });

  it('--verify-dist logic flags unexpected extra files', async () => {
    const { root, packageLock } = fixture();
    const lock = await buildLock({ root, packageLock });
    await copyRuntime({ root, lock, packageLock });
    writeFileSync(join(root, 'dist', 'litert', '0.20.0', 'extra.js'), 'x');
    expect(await verifyDir(lock, join(root, 'dist', 'litert', '0.20.0'))).toEqual(['extra.js: not in the lock']);
  });

  it('the committed lock matches the installed @litert-lm/core files and package-lock.json', async () => {
    const lock = validateLock(JSON.parse(readFileSync(join(webRoot, LOCK_PATH), 'utf8')));
    checkPackageLock(lock, JSON.parse(readFileSync(join(webRoot, 'package-lock.json'), 'utf8')));
    expect(await verifyDir(lock, join(webRoot, 'node_modules', PACKAGE, 'wasm'))).toEqual([]);
  }, 60_000);
});
