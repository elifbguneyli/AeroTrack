/**
 * MOCKED: Gemma weight integrity (ADR-0014 §2, §3). No model is downloaded or run. The Gemma pins are replaced by a
 * 1,000-byte synthetic fixture so the real code paths (streaming hash, marker, local verify, guard) run end to end.
 */
import { fetchModelToCache, MODEL_CACHE } from './download';
import {
  gemmaDownloadIntegrity, hashingTap, inlineHasher, INTEGRITY_MARKER_URL, makeMarker, MISMATCH_MESSAGE, ModelIntegrityError,
  parseMarker, PROPOSAL_MESSAGES, proposalEngineBlocker, ProposalEngineError, readIntegrity, requireProposalEngine,
  verifyCachedModel, workerHasher, type IntegrityState,
} from './integrity';
import { LiteRtGemmaEngine } from './litertEngine';
import { GEMMA_BYTES, GEMMA_REVISION, GEMMA_SHA256, GEMMA_URL } from './models';
import { sha256Hex } from './sha256';
import type { EngineStatus } from './types';

const fixture = vi.hoisted(() => ({ bytes: () => Uint8Array.from({ length: 1000 }, (_, i) => (i * 7) % 251) }));

vi.mock('./models', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./models')>();
  const { sha256Hex: hash } = await import('./sha256');
  return { ...orig, GEMMA_BYTES: 1000, GEMMA_SHA256: hash(fixture.bytes()) };
});

const liteRtImported = vi.hoisted(() => ({ count: 0 }));
vi.mock('@litert-lm/core', () => {
  liteRtImported.count += 1;
  return { getOrLoadGlobalLiteRtLm: vi.fn(), Engine: { create: vi.fn() } };
});

function fakeCacheStorage() {
  const store = new Map<string, Response>();
  const deleted: string[] = [];
  const cache = {
    match: async (url: string) => store.get(url)?.clone(),
    put: async (url: string, res: Response) => {
      store.set(url, new Response(await res.arrayBuffer(), { headers: res.headers }));
    },
    delete: async (url: string) => {
      deleted.push(url);
      return store.delete(url);
    },
  };
  const storage = { open: async (name: string) => { expect(name).toBe(MODEL_CACHE); return cache; } } as unknown as CacheStorage;
  return { storage, store, deleted };
}

function withModel(bytes = fixture.bytes()) {
  const f = fakeCacheStorage();
  f.store.set(GEMMA_URL, new Response(bytes));
  return f;
}

function putMarker(store: Map<string, Response>, marker: unknown) {
  store.set(INTEGRITY_MARKER_URL, new Response(JSON.stringify(marker)));
}

afterEach(() => vi.unstubAllGlobals());

describe('fixture pins', () => {
  it('uses the synthetic 1,000-byte fixture instead of the 2.34 GB model', () => {
    expect(GEMMA_BYTES).toBe(1000);
    expect(GEMMA_SHA256).toBe(sha256Hex(fixture.bytes()));
  });
});

describe('integrity state from the cache (no network)', () => {
  it('is absent without a cached model, unverified without a marker (pre-existing caches)', async () => {
    expect(await readIntegrity(fakeCacheStorage().storage)).toBe('absent');
    expect(await readIntegrity(undefined)).toBe('absent');
    expect(await readIntegrity(withModel().storage)).toBe('unverified');
  });

  it('reads verified and mismatch markers', async () => {
    const a = withModel();
    putMarker(a.store, makeMarker('download', 'verified'));
    expect(await readIntegrity(a.storage)).toBe('verified');
    const b = withModel();
    putMarker(b.store, makeMarker('local-verify', 'mismatch'));
    expect(await readIntegrity(b.storage)).toBe('mismatch');
  });

  it('treats a marker without its model as absent (delete removes both)', async () => {
    const f = fakeCacheStorage();
    putMarker(f.store, makeMarker('download', 'verified'));
    expect(await readIntegrity(f.storage)).toBe('absent');
  });

  it('ignores stale, malformed or extended markers (a pin change invalidates the marker)', async () => {
    const good = makeMarker('download', 'verified');
    const bad: unknown[] = [
      { ...good, revision: 'f'.repeat(40) },
      { ...good, sha256: '0'.repeat(64) },
      { ...good, bytes: 999 },
      { ...good, extra: true },
      { ...good, method: 'trust-me' },
      { ...good, result: 'ok' },
      { ...good, verifiedAt: 'yesterday' },
      { ...good, v: 2 },
      [good],
      null,
    ];
    for (const m of bad) {
      expect(parseMarker(m)).toBeNull();
      const f = withModel();
      putMarker(f.store, m);
      expect(await readIntegrity(f.storage)).toBe('unverified');
    }
    const g = withModel();
    g.store.set(INTEGRITY_MARKER_URL, new Response('{not json'));
    expect(await readIntegrity(g.storage)).toBe('unverified');
    expect(parseMarker(good)).toEqual(good);
    expect(good.revision).toBe(GEMMA_REVISION);
  });
});

describe('"Verify cached model" (OD-13: no re-download)', () => {
  it('hashes the cached file locally, never calls fetch, and records a verified marker', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const f = withModel();
    const progress: number[] = [];
    const r = await verifyCachedModel({ cacheStorage: f.storage, hasherFactory: inlineHasher, onProgress: (n) => progress.push(n), now: () => new Date('2026-12-13T10:00:00Z') });
    expect(r).toEqual({ state: 'verified', bytes: 1000, sha256: GEMMA_SHA256 });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(progress.at(-1)).toBe(1000);
    expect(await readIntegrity(f.storage)).toBe('verified');
    const marker = parseMarker(await f.store.get(INTEGRITY_MARKER_URL)?.clone().json());
    expect(marker).toMatchObject({ method: 'local-verify', result: 'verified', verifiedAt: '2026-12-13T10:00:00.000Z' });
    expect(f.deleted).toEqual([]);
  });

  it('reports a mismatch for tampered bytes, persists it, and does not delete or re-download automatically', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const tampered = fixture.bytes();
    tampered[500] = (tampered[500] ?? 0) ^ 0xff;
    const f = withModel(tampered);
    const r = await verifyCachedModel({ cacheStorage: f.storage, hasherFactory: inlineHasher });
    expect(r.state).toBe('mismatch');
    expect(r.sha256).not.toBe(GEMMA_SHA256);
    expect(await readIntegrity(f.storage)).toBe('mismatch');
    expect(f.store.has(GEMMA_URL)).toBe(true);
    expect(f.deleted).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('reports a truncated cache entry as a mismatch', async () => {
    const f = withModel(fixture.bytes().subarray(0, 999));
    expect((await verifyCachedModel({ cacheStorage: f.storage, hasherFactory: inlineHasher })).state).toBe('mismatch');
  });

  it('returns absent when nothing is cached and stops on abort', async () => {
    expect((await verifyCachedModel({ cacheStorage: fakeCacheStorage().storage })).state).toBe('absent');
    const ac = new AbortController();
    ac.abort();
    await expect(verifyCachedModel({ cacheStorage: withModel().storage, hasherFactory: inlineHasher, signal: ac.signal })).rejects.toThrow(/cancelled/);
  });
});

describe('streaming verification of new downloads', () => {
  const ok = (bytes: Uint8Array<ArrayBuffer>) => vi.fn(async () => new Response(bytes, { headers: { 'content-length': String(bytes.byteLength) } }));

  it('hashes while downloading, stores the model and writes a verified marker', async () => {
    const f = fakeCacheStorage();
    const fetchFn = ok(fixture.bytes());
    const body = await fetchModelToCache(GEMMA_URL, GEMMA_BYTES, () => undefined, undefined, { fetchFn, cacheStorage: f.storage, integrity: gemmaDownloadIntegrity(inlineHasher) });
    expect(new Uint8Array(await new Response(body).arrayBuffer())).toEqual(fixture.bytes());
    expect(await readIntegrity(f.storage)).toBe('verified');
    expect(parseMarker(await f.store.get(INTEGRITY_MARKER_URL)?.clone().json())?.method).toBe('download');
  });

  it('rejects same-size tampered bytes: nothing is cached, no marker, and the entry is deleted defensively', async () => {
    const f = fakeCacheStorage();
    const tampered = fixture.bytes();
    tampered[0] = (tampered[0] ?? 0) ^ 1;
    await expect(fetchModelToCache(GEMMA_URL, GEMMA_BYTES, () => undefined, undefined, { fetchFn: ok(tampered), cacheStorage: f.storage, integrity: gemmaDownloadIntegrity(inlineHasher) }))
      .rejects.toThrow(/SHA-256 checksum; it was not saved/);
    expect(f.store.size).toBe(0);
    expect(f.deleted).toContain(GEMMA_URL);
    expect(await readIntegrity(f.storage)).toBe('absent');
  });

  it('the tap alone rejects a short stream', async () => {
    const tap = hashingTap(10, sha256Hex(new Uint8Array(10)), inlineHasher());
    await expect(new Response(new Response(new Uint8Array(4)).body?.pipeThrough(tap)).arrayBuffer()).rejects.toBeInstanceOf(ModelIntegrityError);
  });
});

describe('Gemma engine refuses a cached file that failed its checksum', () => {
  it('throws before any download or runtime load', async () => {
    const f = withModel();
    putMarker(f.store, makeMarker('local-verify', 'mismatch'));
    const fetchFn = vi.fn();
    const before = liteRtImported.count;
    const engine = new LiteRtGemmaEngine({ cacheStorage: f.storage, fetchFn, hasherFactory: inlineHasher });
    await expect(engine.load(() => undefined)).rejects.toThrow(MISMATCH_MESSAGE);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(liteRtImported.count).toBe(before);
  });
});

describe('hash worker client (fake worker; real worker module below)', () => {
  function fakeWorker(opts: { failOnDigest?: boolean } = {}) {
    let hasher = inlineHasher();
    const posted: number[] = [];
    const w = {
      onmessage: null as ((e: MessageEvent) => void) | null,
      onerror: null as ((e: ErrorEvent) => void) | null,
      terminated: false,
      postMessage(msg: { type: string; bytes?: ArrayBuffer }) {
        setTimeout(async () => {
          if (msg.type === 'update' && msg.bytes) {
            posted.push(msg.bytes.byteLength);
            await hasher.update(new Uint8Array(msg.bytes));
            w.onmessage?.({ data: { type: 'ack', bytes: msg.bytes.byteLength } } as MessageEvent);
          } else if (opts.failOnDigest) {
            w.onmessage?.({ data: { type: 'error', message: 'boom' } } as MessageEvent);
          } else {
            w.onmessage?.({ data: { type: 'digest', hex: await hasher.digest() } } as MessageEvent);
            hasher = inlineHasher();
          }
        }, 0);
      },
      terminate() { w.terminated = true; },
    };
    return { w, posted };
  }

  it('produces the same digest, copies chunks (the original still feeds the cache) and applies backpressure', async () => {
    const { w, posted } = fakeWorker();
    const h = workerHasher(() => w, 100);
    const data = fixture.bytes();
    const chunk = data.subarray(0, 300);
    const pending = h.update(chunk);
    let settled = false;
    void pending.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false); // 300 bytes in flight > 100: waits for the ack
    await pending;
    expect(chunk.byteLength).toBe(300); // not detached by the transfer
    await h.update(data.subarray(300));
    expect(await h.digest()).toBe(sha256Hex(data));
    expect(posted).toEqual([300, 700]);
    expect(w.terminated).toBe(true);
  });

  it('surfaces worker errors', async () => {
    const { w } = fakeWorker({ failOnDigest: true });
    const h = workerHasher(() => w);
    await h.update(new Uint8Array(4));
    await expect(h.digest()).rejects.toThrow(/hash worker failed: boom/);
    await expect(h.update(new Uint8Array(1))).rejects.toThrow(/boom/);
  });
});

describe('sha256.worker.ts message protocol', () => {
  it('hashes posted chunks, acknowledges them and returns the digest', async () => {
    const out: unknown[] = [];
    const fakeSelf = { onmessage: null as ((e: MessageEvent) => void) | null, postMessage: (m: unknown) => out.push(m) };
    vi.stubGlobal('self', fakeSelf);
    vi.resetModules();
    await import('./sha256.worker');
    const send = (data: unknown) => fakeSelf.onmessage?.({ data } as MessageEvent);
    send({ type: 'update', bytes: new TextEncoder().encode('ab').buffer });
    send({ type: 'update', bytes: new TextEncoder().encode('c').buffer });
    send({ type: 'digest' });
    expect(out).toEqual([
      { type: 'ack', bytes: 2 },
      { type: 'ack', bytes: 1 },
      { type: 'digest', hex: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' },
    ]);
  });
});

describe('proposal engine guard (Gemma only, verified only)', () => {
  const gemma: EngineStatus = { state: 'ready', modelId: 'gemma-4-e2b', device: 'webgpu' };
  const qwenGpu: EngineStatus = { state: 'ready', modelId: 'qwen2.5-0.5b', device: 'webgpu' };
  const qwenCpu: EngineStatus = { state: 'ready', modelId: 'qwen2.5-0.5b', device: 'wasm' };
  const gemmaWasm: EngineStatus = { state: 'ready', modelId: 'gemma-4-e2b', device: 'wasm' };
  const loading: EngineStatus = { state: 'initializing', modelId: 'gemma-4-e2b', progress: { phase: 'initializing', loadedBytes: 0, totalBytes: 0, fromCache: true } };
  const all: IntegrityState[] = ['absent', 'unverified', 'verifying', 'verified', 'mismatch'];

  it('allows only a ready, WebGPU, checksum-verified Gemma', () => {
    expect(proposalEngineBlocker(gemma, 'verified')).toBeNull();
    expect(() => requireProposalEngine(gemma, 'verified')).not.toThrow();
  });

  it('never allows Qwen, whatever the integrity state', () => {
    for (const s of [qwenGpu, qwenCpu]) {
      for (const i of all) {
        expect(proposalEngineBlocker(s, i)).not.toBeNull();
        expect(() => requireProposalEngine(s, i)).toThrow(ProposalEngineError);
      }
      expect(proposalEngineBlocker(s, 'verified')).toBe(PROPOSAL_MESSAGES.engine);
    }
  });

  it('refuses unverified, verifying and mismatched Gemma, and Gemma that is not ready', () => {
    expect(proposalEngineBlocker(gemma, 'unverified')).toBe(PROPOSAL_MESSAGES.unverified);
    expect(proposalEngineBlocker(gemma, 'verifying')).toBe(PROPOSAL_MESSAGES.unverified);
    expect(proposalEngineBlocker(gemma, 'absent')).toBe(PROPOSAL_MESSAGES.unverified);
    expect(proposalEngineBlocker(gemma, 'mismatch')).toBe(PROPOSAL_MESSAGES.mismatch);
    expect(proposalEngineBlocker(gemmaWasm, 'verified')).toBe(PROPOSAL_MESSAGES.engine);
    expect(proposalEngineBlocker(loading, 'verified')).toBe(PROPOSAL_MESSAGES.engine);
    expect(proposalEngineBlocker({ state: 'idle' }, 'verified')).toBe(PROPOSAL_MESSAGES.engine);
    expect(() => requireProposalEngine(gemma, 'unverified')).toThrow(PROPOSAL_MESSAGES.unverified);
  });

  it('stops a Qwen proposal before the engine generates anything', async () => {
    const generate = vi.fn(async () => '{}');
    const propose = async (status: EngineStatus, integrity: IntegrityState) => {
      requireProposalEngine(status, integrity);
      return generate();
    };
    await expect(propose(qwenGpu, 'verified')).rejects.toThrow(ProposalEngineError);
    expect(generate).not.toHaveBeenCalled();
  });
});
