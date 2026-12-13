/**
 * MOCKED / UNIT TESTS for the local AI layer. No model is downloaded or run here; real inference is exercised by
 * web/e2e/local-ai.mjs in a real browser (see docs/test-report.md).
 */
import { AGENTS, SKILLS } from '../agents/registry';
import { checkDevice, blockersFor, deviceFor, type DeviceReport } from './compat';
import { fetchModelToCache, MODEL_CACHE } from './download';
import { draftToProfile, loadChats, loadCustomAgents, saveChats, saveCustomAgents, slugify, CHATS_KEY, CUSTOM_AGENTS_KEY } from './localStore';
import { GEMMA_URL, LITERT_VERSION, LITERT_WASM_BASE, MODELS, formatBytes } from './models';
import runtimeLock from './litert-runtime.lock.json';
import netlifyToml from '../../../netlify.toml?raw';
import { buildAgentPrompt, buildConsolidationPrompt, buildGeneratorPrompt, parseGeneratedAgent, pickSpecialists, retrieveFor } from './prompts';
import { Bm25Index, chunkMarkdown, loadKnowledgeIndex } from './retrieval';
import pkgLock from '../../package-lock.json';

function fakeCacheStorage() {
  const store = new Map<string, Response>();
  const cache = {
    match: async (url: string) => {
      const r = store.get(url);
      return r ? r.clone() : undefined;
    },
    put: async (url: string, res: Response) => {
      store.set(url, new Response(await res.arrayBuffer(), { headers: res.headers }));
    },
    delete: async (url: string) => store.delete(url),
  };
  return { storage: { open: async (name: string) => { expect(name).toBe(MODEL_CACHE); return cache; } } as unknown as CacheStorage, store };
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<number> {
  const reader = stream.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return n;
    n += value.byteLength;
  }
}

describe('model catalogue', () => {
  it('pins Gemma 4 E2B (LiteRT-LM web file) and the Qwen fallback with sizes', () => {
    expect(GEMMA_URL).toMatch(/litert-community\/gemma-4-E2B-it-litert-lm\/resolve\/[0-9a-f]{40}\/gemma-4-E2B-it-gpu\.litertlm$/);
    expect(MODELS['gemma-4-e2b'].downloadBytes.webgpu).toBe(2_340_870_772);
    expect(MODELS['gemma-4-e2b'].requiresWebGpu).toBe(true);
    expect(MODELS['qwen2.5-0.5b'].downloadBytes.wasm).toBeLessThan(600_000_000);
    expect(formatBytes(2_340_870_772)).toBe('2.34 GB');
    expect(formatBytes(519_137_249)).toBe('519 MB');
  });

  it('self-hosts the LiteRT-LM runtime at a same-origin path pinned to the installed version and the hash lock (ADR-0014)', () => {
    const lock = pkgLock as { packages: Record<string, { version?: string; integrity?: string }> };
    const entry = lock.packages['node_modules/@litert-lm/core'];
    expect(entry?.version).toBe(LITERT_VERSION);
    expect(runtimeLock.version).toBe(LITERT_VERSION);
    expect(runtimeLock.tarballIntegrity).toBe(entry?.integrity);
    expect(LITERT_WASM_BASE).toBe(`/litert/${LITERT_VERSION}/`);
    expect(new URL(LITERT_WASM_BASE, 'https://app.example.com').origin).toBe('https://app.example.com');
    // All four variants (the browser picks one by relaxed-SIMD and JSPI support), .js + .wasm each.
    expect(runtimeLock.files).toHaveLength(8);
    expect(runtimeLock.files.reduce((n, f) => n + f.bytes, 0)).toBe(121_122_375);
    for (const f of runtimeLock.files) expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('the CSP no longer allows any third-party script host (jsDelivr removed)', () => {
    const csp = /Content-Security-Policy = "([^"]+)"/.exec(netlifyToml)?.[1] ?? '';
    expect(csp).not.toBe('');
    expect(csp).not.toMatch(/jsdelivr/i);
    expect(/script-src ([^;]+)/.exec(csp)?.[1]?.trim()).toBe("'self' 'wasm-unsafe-eval'");
    expect(csp).toContain("worker-src 'self'");
  });
});

describe('device compatibility', () => {
  const base: DeviceReport = { webgpu: false, webgpuDetail: '', shaderF16: false, cacheApi: true, worker: true };
  it('requires WebGPU for Gemma and falls back to WASM for Qwen', () => {
    expect(deviceFor('gemma-4-e2b', base)).toBeNull();
    expect(blockersFor('gemma-4-e2b', base)[0]).toMatch(/needs WebGPU/);
    expect(deviceFor('qwen2.5-0.5b', base)).toBe('wasm');
    expect(deviceFor('qwen2.5-0.5b', { ...base, webgpu: true, shaderF16: true })).toBe('webgpu');
    expect(blockersFor('qwen2.5-0.5b', { ...base, storageFreeBytes: 10 })).toContain('Not enough free browser storage for the model.');
  });

  it('reads adapter features and storage estimates', async () => {
    const nav = {
      gpu: { requestAdapter: async () => ({ features: new Set(['shader-f16']) }) },
      storage: { estimate: async () => ({ quota: 5e9, usage: 1e9 }) },
      deviceMemory: 8,
    } as unknown as Navigator;
    const r = await checkDevice(nav);
    expect(r).toMatchObject({ webgpu: true, shaderF16: true, storageFreeBytes: 4e9, deviceMemoryGb: 8 });
  });
});

describe('consent-gated download with progress (mocked fetch and Cache API)', () => {
  it('reports progress, stores the file and serves later loads from the cache', async () => {
    const { storage } = fakeCacheStorage();
    const bytes = new Uint8Array(1000);
    const fetchFn = vi.fn(async () => new Response(bytes, { headers: { 'content-length': '1000' } }));
    const progress: number[] = [];
    const stream = await fetchModelToCache('https://huggingface.co/x', 1000, (p) => progress.push(p.loadedBytes), undefined, { fetchFn, cacheStorage: storage });
    expect(await readAll(stream)).toBe(1000);
    expect(progress.at(-1)).toBe(1000);
    const fromCache: boolean[] = [];
    await fetchModelToCache('https://huggingface.co/x', 1000, (p) => fromCache.push(p.fromCache), undefined, { fetchFn, cacheStorage: storage });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fromCache).toEqual([true]);
  });

  it('rejects HTTP errors and truncated downloads without caching them', async () => {
    const { storage, store } = fakeCacheStorage();
    await expect(fetchModelToCache('u1', 10, () => undefined, undefined, { fetchFn: async () => new Response('no', { status: 403 }), cacheStorage: storage })).rejects.toThrow(/HTTP 403/);
    await expect(fetchModelToCache('u2', 10, () => undefined, undefined, { fetchFn: async () => new Response(new Uint8Array(4)), cacheStorage: storage })).rejects.toThrow(/expected 10/);
    expect(store.size).toBe(0);
  });
});

describe('retrieval over the real project knowledge', () => {
  it('chunks markdown by headings and ranks with BM25', () => {
    const passages = chunkMarkdown('docs/x.md', '# T\n\n## Repair turnaround\nShop TAT is measured from vendor receipt to release.\n\n## Customs\nCustoms holds delay shipments at the border.');
    expect(passages.map((p) => p.heading)).toEqual(['Repair turnaround', 'Customs']);
    const index = new Bm25Index(passages);
    expect(index.search('customs hold')[0]?.heading).toBe('Customs');
    expect(index.search('the and of')).toEqual([]);
  });

  it('loads research docs, skills and knowledge folders and finds relevant passages for an agent', async () => {
    const index = await loadKnowledgeIndex();
    expect(index.size).toBeGreaterThan(200);
    const kenji = AGENTS.find((a) => a.id === 'mro-specialist');
    if (!kenji) throw new Error('missing agent');
    const hits = retrieveFor(kenji, index, 'beyond economical repair BER threshold');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.path.includes('03-mro-workflows') || h.path.includes('mro-repair-lifecycle'))).toBe(true);
  });
});

describe('prompt building (grounding and sources)', () => {
  const sofia = AGENTS.find((a) => a.id === 'procurement-specialist');
  if (!sofia) throw new Error('missing agent');

  it('builds a persona system prompt with guardrails, context tags, history and sources', () => {
    const index = new Bm25Index(chunkMarkdown('docs/01-aviation-procurement.md', '# P\n\n## AOG\nAOG means aircraft on ground; buyers compare quotes quickly.'));
    const passages = retrieveFor(sofia, index, 'AOG quotes');
    const bundle = buildAgentPrompt(sofia, SKILLS, passages, { text: 'Headline KPIs: total purchase orders 29.', sources: ['AeroTrack data: dashboard KPIs'] },
      [{ role: 'user', content: 'Earlier question' }, { role: 'assistant', content: 'Earlier answer' }], 'How do I handle an AOG?');
    const system = bundle.messages[0]?.content ?? '';
    expect(system).toContain('You are Sofia');
    expect(system).toContain('fast-talking ex-AOG-desk buyer');
    expect(system).toContain('procurement-workflows');
    expect(system).toMatch(/never make customs/i);
    expect(system).toContain('[S1] docs/01-aviation-procurement.md — AOG');
    expect(system).toContain('total purchase orders 29');
    expect(bundle.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(bundle.sources).toEqual(expect.arrayContaining(['Agent definition: .claude/agents/procurement-specialist.md', '[S1] docs/01-aviation-procurement.md — AOG', '[S2] AeroTrack data: dashboard KPIs']));
  });

  it('picks relevant specialists for the whole team and builds the consolidation prompt', () => {
    const panel = pickSpecialists(AGENTS, 'Customs holds and shipment delays on repair returns');
    expect(panel.length).toBeGreaterThanOrEqual(2);
    expect(panel.map((a) => a.id)).toContain('logistics-trade-specialist');
    expect(panel.map((a) => a.id)).not.toContain('orchestrator');
    const maya = AGENTS[0];
    if (!maya) throw new Error('missing');
    const msgs = buildConsolidationPrompt(maya, 'Q?', panel.map((a) => ({ agent: a, answer: `answer from ${a.firstName}` })));
    expect(msgs[1]?.content).toContain(`answer from ${panel[0]?.firstName}`);
  });

  it('parses generated agent JSON robustly and rejects unusable output', () => {
    expect(buildGeneratorPrompt('lease return expert').map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(buildGeneratorPrompt('x')[2]?.content).toContain('"firstName":"Mira"');
    const raw = 'Sure! {"firstName":"Lena Marie","role":"Lease Return Specialist","personality":"Calm","communicationStyle":"Checklists","workingApproach":"Records first","responsibilities":["Check records","Plan redelivery"],"expertise":"LLP back-to-birth; condition reports","instructions":"Never make airworthiness determinations."} done';
    const draft = parseGeneratedAgent(raw);
    expect(draft).toMatchObject({ firstName: 'Lena', role: 'Lease Return Specialist', responsibilities: ['Check records', 'Plan redelivery'], expertise: ['LLP back-to-birth', 'condition reports'] });
    expect(parseGeneratedAgent('no json here')).toBeNull();
    expect(parseGeneratedAgent('{"firstName": ')).toBeNull();
    expect(parseGeneratedAgent('{"name":"x"}')).toBeNull();
    // synonyms and fences from small models; company-like names are not accepted as a first name
    expect(parseGeneratedAgent('```json\n{"name":"AeroTrack","title":"Lease Expert","duties":["Check records"],"specialty":"leasing",}\n```')).toMatchObject({ firstName: '', role: 'Lease Expert', responsibilities: ['Check records'], expertise: ['leasing'] });
  });
});

describe('local persistence (generated agents and chat history)', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips generated agents and conversation history', () => {
    const draft = parseGeneratedAgent('{"firstName":"Lena","role":"Lease Return Specialist","responsibilities":["Check records"],"expertise":["LLPs"],"instructions":"Be careful."}');
    if (!draft) throw new Error('parse failed');
    const id = slugify(draft.firstName, draft.role);
    expect(id).toBe('custom-lena-lease-return-specialist');
    const profile = draftToProfile(draft, id, []);
    saveCustomAgents([profile]);
    expect(loadCustomAgents()[0]).toMatchObject({ id, firstName: 'Lena', model: 'local', skills: expect.arrayContaining(['aerotrack-domain-primer']) });
    saveChats({ [id]: [{ role: 'user', content: 'Hi', at: 'now' }, { role: 'assistant', content: 'Hello', sources: ['[S1] x'], at: 'now' }] });
    expect(loadChats()[id]).toHaveLength(2);
  });

  it('ignores tampered or malformed storage instead of crashing', () => {
    localStorage.setItem(CUSTOM_AGENTS_KEY, '{not json');
    expect(loadCustomAgents()).toEqual([]);
    localStorage.setItem(CUSTOM_AGENTS_KEY, JSON.stringify([{ id: 'orchestrator', firstName: 'X', role: 'Y' }, { id: 'custom-ok', firstName: 'A', role: 'B', __proto__: { polluted: true } }]));
    expect(loadCustomAgents().map((a) => a.id)).toEqual(['custom-ok']);
    localStorage.setItem(CHATS_KEY, JSON.stringify({ 'bad key!': [], ok: [{ role: 'system', content: 'x' }, { role: 'user', content: 'y' }] }));
    expect(loadChats()).toEqual({ ok: [expect.objectContaining({ role: 'user', content: 'y' })] });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
