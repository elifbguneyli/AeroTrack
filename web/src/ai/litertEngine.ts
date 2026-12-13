/**
 * Gemma 4 E2B on Google's LiteRT-LM Web runtime (WebGPU). The model is downloaded with consent into the Cache
 * API (download.ts), hashed while it streams (integrity.ts), and streamed into the engine. The WASM runtime loads
 * from our own origin (/litert/<version>/, ADR-0014 §1). A cached file that failed its checksum is never loaded.
 */
import { GEMMA_BYTES, GEMMA_URL, LITERT_WASM_BASE } from './models';
import { fetchModelToCache } from './download';
import { gemmaDownloadIntegrity, MISMATCH_MESSAGE, ModelIntegrityError, readIntegrity, type HasherFactory } from './integrity';
import type { ChatMessage, GenerateOptions, LoadProgress, LocalEngine } from './types';

type LiteRt = typeof import('@litert-lm/core');
type LiteEngine = Awaited<ReturnType<LiteRt['Engine']['create']>>;

function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((p) => (p && typeof p === 'object' && 'text' in p && typeof p.text === 'string' ? p.text : '')).join('');
  }
  return '';
}

export class LiteRtGemmaEngine implements LocalEngine {
  readonly modelId = 'gemma-4-e2b' as const;
  readonly device = 'webgpu' as const;
  private engine: LiteEngine | null = null;

  private readonly deps: { cacheStorage?: CacheStorage; hasherFactory?: HasherFactory; fetchFn?: typeof fetch };

  constructor(deps: { cacheStorage?: CacheStorage; hasherFactory?: HasherFactory; fetchFn?: typeof fetch } = {}) {
    this.deps = deps;
  }

  async load(onProgress: (p: LoadProgress) => void, signal?: AbortSignal): Promise<void> {
    // Unknown bytes are not fed to the WASM parser (ADR-0014 §2, state "mismatch").
    if ((await readIntegrity(this.deps.cacheStorage ?? globalThis.caches)) === 'mismatch') throw new ModelIntegrityError(MISMATCH_MESSAGE);
    const stream = await fetchModelToCache(GEMMA_URL, GEMMA_BYTES, onProgress, signal, {
      fetchFn: this.deps.fetchFn,
      cacheStorage: this.deps.cacheStorage,
      integrity: gemmaDownloadIntegrity(this.deps.hasherFactory),
    });
    onProgress({ phase: 'initializing', loadedBytes: GEMMA_BYTES, totalBytes: GEMMA_BYTES, fromCache: true });
    const lib = await import('@litert-lm/core');
    await lib.getOrLoadGlobalLiteRtLm(LITERT_WASM_BASE); // safe to call again after unload/reload in the same tab
    this.engine = await lib.Engine.create({ model: stream, mainExecutorSettings: { maxNumTokens: 8192 } });
  }

  async generate(messages: ChatMessage[], options: GenerateOptions): Promise<string> {
    if (!this.engine) throw new Error('The local model is not loaded.');
    const history = messages.slice(0, -1);
    const last = messages.at(-1);
    if (!last || last.role !== 'user') throw new Error('The last message must come from the user.');
    const conversation = await this.engine.createConversation({
      preface: { messages: history.map((m) => ({ role: m.role, content: m.content })) },
      sessionConfig: { maxOutputTokens: options.maxTokens, samplerParams: { type: 'TOP_P' as never, temperature: options.temperature, p: 0.95, k: 40 } },
    });
    const onAbort = () => conversation.cancel();
    options.signal?.addEventListener('abort', onAbort);
    let text = '';
    try {
      const stream = conversation.sendMessageStreaming(last.content);
      const reader = stream.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const piece = textOf(value?.content);
        if (piece) {
          text += piece;
          options.onToken?.(piece);
        }
        if (options.signal?.aborted) break;
      }
    } finally {
      options.signal?.removeEventListener('abort', onAbort);
      await conversation.delete().catch(() => undefined);
    }
    return text.trim();
  }

  async dispose(): Promise<void> {
    await this.engine?.delete().catch(() => undefined);
    this.engine = null;
  }
}
