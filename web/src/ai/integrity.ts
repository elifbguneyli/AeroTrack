/**
 * Gemma weight integrity (ADR-0014 §2, §3; closes A2-S-08 when built).
 *
 * - New downloads are hashed while they stream into the Cache API (`gemmaDownloadIntegrity`); a size or SHA-256
 *   mismatch rejects the stream, so `cache.put` fails and nothing is committed.
 * - Models cached before this change stay usable for chat but are "unverified" until the user runs
 *   "Verify cached model" (`verifyCachedModel`), which hashes the cached bytes locally. It never calls fetch (OD-13).
 * - Code proposals need a ready, WebGPU, verified Gemma (`requireProposalEngine`). Qwen is never allowed.
 *
 * The marker lives in the same cache as the model, under a same-origin key that is never fetched from the network.
 * It is valid only while revision, SHA-256 and size equal the current pins, so a pin change invalidates it.
 */
import { MODEL_CACHE } from './download';
import { GEMMA_BYTES, GEMMA_REVISION, GEMMA_SHA256, GEMMA_URL } from './models';
import { Sha256 } from './sha256';
import type { EngineStatus } from './types';

export type IntegrityState = 'absent' | 'unverified' | 'verifying' | 'verified' | 'mismatch';

export const INTEGRITY_MARKER_URL = '/__aerotrack/model-integrity/gemma-4-e2b.json';

/** Bytes posted to the hash worker but not yet acknowledged before the producer waits (bounded memory). */
export const MAX_HASH_IN_FLIGHT = 8 * 1024 * 1024;

export interface IntegrityMarker {
  v: 1;
  modelId: 'gemma-4-e2b';
  revision: string;
  sha256: string;
  bytes: number;
  verifiedAt: string;
  method: 'download' | 'local-verify';
  /** `mismatch` is persisted so a tampered or corrupt file is not fed to the runtime after a page reload. */
  result: 'verified' | 'mismatch';
}

const MARKER_KEYS = ['bytes', 'method', 'modelId', 'result', 'revision', 'sha256', 'v', 'verifiedAt'].join(',');

/** Strict marker parser: exact keys, current pins, known values. Anything else is treated as no marker. */
export function parseMarker(raw: unknown): IntegrityMarker | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  if (Object.keys(m).sort().join(',') !== MARKER_KEYS) return null;
  if (m.v !== 1 || m.modelId !== 'gemma-4-e2b') return null;
  if (m.revision !== GEMMA_REVISION || m.sha256 !== GEMMA_SHA256 || m.bytes !== GEMMA_BYTES) return null;
  if (m.method !== 'download' && m.method !== 'local-verify') return null;
  if (m.result !== 'verified' && m.result !== 'mismatch') return null;
  if (typeof m.verifiedAt !== 'string' || Number.isNaN(Date.parse(m.verifiedAt))) return null;
  return m as unknown as IntegrityMarker;
}

export function makeMarker(method: IntegrityMarker['method'], result: IntegrityMarker['result'], now = new Date()): IntegrityMarker {
  return { v: 1, modelId: 'gemma-4-e2b', revision: GEMMA_REVISION, sha256: GEMMA_SHA256, bytes: GEMMA_BYTES, verifiedAt: now.toISOString(), method, result };
}

async function writeMarker(cache: Cache, marker: IntegrityMarker): Promise<void> {
  await cache.put(INTEGRITY_MARKER_URL, new Response(JSON.stringify(marker), { headers: { 'content-type': 'application/json' } }));
}

/** Current integrity of the cached Gemma model, from the cache alone (no network). */
export async function readIntegrity(cacheStorage: CacheStorage | undefined = globalThis.caches): Promise<Exclude<IntegrityState, 'verifying'>> {
  if (!cacheStorage) return 'absent';
  const cache = await cacheStorage.open(MODEL_CACHE);
  const model = await cache.match(GEMMA_URL);
  if (!model) return 'absent';
  // Presence only; never read 2.34 GB here. Not awaited: cancelling a tee'd body can wait for the other branch.
  model.body?.cancel().catch(() => undefined);
  const entry = await cache.match(INTEGRITY_MARKER_URL);
  if (!entry) return 'unverified';
  let marker: IntegrityMarker | null = null;
  try {
    marker = parseMarker(await entry.json());
  } catch {
    marker = null;
  }
  if (!marker) return 'unverified';
  return marker.result === 'verified' ? 'verified' : 'mismatch';
}

export async function deleteIntegrityMarker(cacheStorage: CacheStorage | undefined = globalThis.caches): Promise<void> {
  if (!cacheStorage) return;
  const cache = await cacheStorage.open(MODEL_CACHE);
  await cache.delete(INTEGRITY_MARKER_URL);
}

// ---------------------------------------------------------------------------------------------------------------
// Hashers

export interface StreamHasher {
  update(chunk: Uint8Array): Promise<void>;
  /** Resolves with the lower-case hex digest. The hasher cannot be used afterwards. */
  digest(): Promise<string>;
  dispose(): void;
}

export type HasherFactory = () => StreamHasher;

/** Main-thread hasher (tests, and browsers without module workers). */
export function inlineHasher(): StreamHasher {
  const h = new Sha256();
  return {
    update: async (chunk) => {
      h.update(chunk);
    },
    digest: async () => h.hex(),
    dispose: () => undefined,
  };
}

interface WorkerLike {
  postMessage(message: unknown, transfer: Transferable[]): void;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  terminate(): void;
}

/**
 * Hasher backed by the dedicated hash worker. Each chunk is copied (the original still feeds the cache) and the
 * copy is transferred. `update` waits for acknowledgements whenever more than MAX_HASH_IN_FLIGHT bytes are queued.
 */
export function workerHasher(
  createWorker: () => WorkerLike = () => new Worker(new URL('./sha256.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike,
  maxInFlight = MAX_HASH_IN_FLIGHT,
): StreamHasher {
  const worker = createWorker();
  let inFlight = 0;
  let failure: Error | null = null;
  let waiters: { resolve: () => void; reject: (e: Error) => void }[] = [];
  let pendingDigest: { resolve: (hex: string) => void; reject: (e: Error) => void } | null = null;

  const fail = (error: Error) => {
    failure ??= error;
    for (const w of waiters) w.reject(failure);
    waiters = [];
    pendingDigest?.reject(failure);
    pendingDigest = null;
    worker.terminate();
  };
  worker.onmessage = (event: MessageEvent) => {
    const msg = event.data as { type: string; bytes?: number; hex?: string; message?: string };
    if (msg.type === 'ack') {
      inFlight -= msg.bytes ?? 0;
      if (inFlight <= maxInFlight) {
        for (const w of waiters) w.resolve();
        waiters = [];
      }
    } else if (msg.type === 'digest' && typeof msg.hex === 'string') {
      pendingDigest?.resolve(msg.hex);
      pendingDigest = null;
      worker.terminate();
    } else if (msg.type === 'error') {
      fail(new Error(`The hash worker failed: ${msg.message ?? 'unknown error'}`));
    }
  };
  worker.onerror = (event: ErrorEvent) => fail(new Error(`The hash worker failed: ${event.message || 'could not start'}`));

  return {
    async update(chunk) {
      if (failure) throw failure;
      const copy = chunk.slice();
      inFlight += copy.byteLength;
      worker.postMessage({ type: 'update', bytes: copy.buffer }, [copy.buffer]);
      if (inFlight > maxInFlight) await new Promise<void>((resolve, reject) => waiters.push({ resolve, reject }));
      if (failure) throw failure;
    },
    digest() {
      if (failure) return Promise.reject(failure);
      return new Promise<string>((resolve, reject) => {
        pendingDigest = { resolve, reject };
        worker.postMessage({ type: 'digest' }, []);
      });
    },
    dispose: () => worker.terminate(),
  };
}

export const defaultHasherFactory: HasherFactory = () => (typeof Worker === 'undefined' ? inlineHasher() : workerHasher());

// ---------------------------------------------------------------------------------------------------------------
// Verification

export class ModelIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ModelIntegrityError';
  }
}

export const MISMATCH_MESSAGE = 'The cached model does not match the published SHA-256 checksum. Delete it and download it again.';

/**
 * Transform stream that hashes every chunk on its way into the cache. `flush` awaits the digest and throws on a
 * size or hash mismatch, which makes `cache.put` reject so the bytes are never committed.
 */
export function hashingTap(expectedBytes: number, expectedSha256: string, hasher: StreamHasher): TransformStream<Uint8Array, Uint8Array> {
  let seen = 0;
  // `cancel` (stream aborted mid-download) is in the Streams spec but not yet in TypeScript's DOM Transformer type.
  const transformer: Transformer<Uint8Array, Uint8Array> & { cancel?: () => void } = {
    async transform(chunk, controller) {
      seen += chunk.byteLength;
      await hasher.update(chunk);
      controller.enqueue(chunk);
    },
    async flush() {
      const hex = await hasher.digest();
      if (seen !== expectedBytes) throw new ModelIntegrityError(`Downloaded ${seen} bytes but expected ${expectedBytes}; the model was not saved.`);
      if (hex !== expectedSha256) throw new ModelIntegrityError('The downloaded model does not match the published SHA-256 checksum; it was not saved.');
    },
    cancel() {
      hasher.dispose();
    },
  };
  return new TransformStream<Uint8Array, Uint8Array>(transformer);
}

/** Download hooks for fetchModelToCache: hash while streaming, then write the "verified" marker after cache.put. */
export function gemmaDownloadIntegrity(hasherFactory: HasherFactory = defaultHasherFactory) {
  return {
    tap: () => hashingTap(GEMMA_BYTES, GEMMA_SHA256, hasherFactory()),
    afterStore: (cache: Cache) => writeMarker(cache, makeMarker('download', 'verified')),
  };
}

export interface VerifyResult {
  state: 'verified' | 'mismatch' | 'absent';
  bytes: number;
  sha256?: string;
}

/**
 * "Verify cached model": hashes the cached Gemma file locally and records the result. Makes no network request and
 * never deletes or re-downloads anything; on a mismatch the UI offers "Delete and download again".
 */
export async function verifyCachedModel(options: {
  cacheStorage?: CacheStorage;
  hasherFactory?: HasherFactory;
  onProgress?: (loadedBytes: number, totalBytes: number) => void;
  signal?: AbortSignal;
  now?: () => Date;
} = {}): Promise<VerifyResult> {
  const cacheStorage = options.cacheStorage ?? globalThis.caches;
  if (!cacheStorage) return { state: 'absent', bytes: 0 };
  const cache = await cacheStorage.open(MODEL_CACHE);
  const entry = await cache.match(GEMMA_URL);
  if (!entry?.body) return { state: 'absent', bytes: 0 };
  const hasher = (options.hasherFactory ?? defaultHasherFactory)();
  const reader = entry.body.getReader();
  let bytes = 0;
  try {
    for (;;) {
      if (options.signal?.aborted) throw new Error('Verification cancelled.');
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      await hasher.update(value);
      options.onProgress?.(bytes, GEMMA_BYTES);
    }
  } catch (error) {
    hasher.dispose();
    reader.cancel().catch(() => undefined); // not awaited (see readIntegrity)
    throw error;
  }
  const sha256 = await hasher.digest();
  const ok = bytes === GEMMA_BYTES && sha256 === GEMMA_SHA256;
  await writeMarker(cache, makeMarker('local-verify', ok ? 'verified' : 'mismatch', options.now?.()));
  return { state: ok ? 'verified' : 'mismatch', bytes, sha256 };
}

// ---------------------------------------------------------------------------------------------------------------
// Proposal engine guard (used by WP5.1; the only route to the proposal prompt)

export class ProposalEngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProposalEngineError';
  }
}

export const PROPOSAL_MESSAGES = {
  engine: 'Code proposals need Gemma 4 (WebGPU).',
  unverified: 'Verify the cached Gemma model before creating code proposals (no download needed).',
  mismatch: 'The cached Gemma model failed its checksum. Delete and download it again.',
} as const;

/** Why proposal mode is unavailable, or null when a ready, WebGPU, checksum-verified Gemma model is loaded. */
export function proposalEngineBlocker(status: EngineStatus, integrity: IntegrityState): string | null {
  if (integrity === 'mismatch') return PROPOSAL_MESSAGES.mismatch;
  if (status.state !== 'ready' || status.modelId !== 'gemma-4-e2b' || status.device !== 'webgpu') return PROPOSAL_MESSAGES.engine;
  if (integrity !== 'verified') return PROPOSAL_MESSAGES.unverified;
  return null;
}

/** Throws ProposalEngineError unless proposal mode is allowed. Qwen (or any non-Gemma engine) is always refused. */
export function requireProposalEngine(status: EngineStatus, integrity: IntegrityState): void {
  const blocker = proposalEngineBlocker(status, integrity);
  if (blocker) throw new ProposalEngineError(blocker);
}
