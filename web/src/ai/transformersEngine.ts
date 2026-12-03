/** Main-thread proxy for the Transformers.js worker (fallback model). */
import { MODELS } from './models';
import { EngineCrashedError, type ChatMessage, type GenerateOptions, type LoadProgress, type LocalEngine } from './types';

type OutMsg =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'error'; id?: number; message: string }
  | { type: 'token'; id: number; text: string }
  | { type: 'done'; id: number; text: string };

interface Pending {
  reject: (error: Error) => void;
  cleanup: () => void;
}

export class TransformersQwenEngine implements LocalEngine {
  readonly modelId = 'qwen2.5-0.5b' as const;
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private crashed: string | null = null;

  constructor(readonly device: 'webgpu' | 'wasm') {}

  load(onProgress: (p: LoadProgress) => void, signal?: AbortSignal): Promise<void> {
    const worker = new Worker(new URL('./transformers.worker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;
    this.crashed = null;
    const expected = MODELS['qwen2.5-0.5b'].downloadBytes[this.device] ?? 0;
    return new Promise((resolve, reject) => {
      let loaded = false;
      const fail = (message: string) => {
        worker.terminate();
        this.worker = null;
        reject(new Error(message));
      };
      signal?.addEventListener('abort', () => !loaded && fail('Download cancelled.'));
      // Before the model is ready a worker error fails the load; afterwards it is a crash that must reject every
      // pending request at once (previously it silently terminated the worker and left requests hanging).
      worker.onerror = (e) => {
        e.preventDefault();
        if (loaded) this.crash(e.message || 'The model worker stopped unexpectedly.');
        else fail(e.message || 'The model worker failed to start.');
      };
      worker.onmessageerror = () => loaded && this.crash('The model worker sent an unreadable message.');
      worker.onmessage = (event: MessageEvent<OutMsg>) => {
        const msg = event.data;
        if (msg.type === 'progress') {
          const total = Math.max(msg.total, expected);
          const phase = msg.loaded >= msg.total && msg.total >= expected * 0.98 ? 'initializing' : 'downloading';
          onProgress({ phase, loadedBytes: msg.loaded, totalBytes: total, fromCache: false });
        } else if (msg.type === 'ready') {
          loaded = true;
          resolve();
        } else if (msg.type === 'error' && msg.id === undefined) {
          if (loaded) this.crash(msg.message);
          else fail(msg.message);
        }
      };
      worker.postMessage({ type: 'load', device: this.device });
    });
  }

  /** Marks the worker as failed, terminates it and rejects every pending request with EngineCrashedError. */
  private crash(message: string): void {
    this.crashed = message;
    this.worker?.terminate();
    this.worker = null;
    for (const p of this.pending.values()) {
      p.cleanup();
      p.reject(new EngineCrashedError(message));
    }
    this.pending.clear();
  }

  generate(messages: ChatMessage[], options: GenerateOptions): Promise<string> {
    const worker = this.worker;
    if (this.crashed) return Promise.reject(new EngineCrashedError(this.crashed));
    if (!worker) return Promise.reject(new Error('The local model is not loaded.'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const onAbort = () => worker.postMessage({ type: 'abort' });
      const cleanup = () => {
        worker.removeEventListener('message', handler);
        options.signal?.removeEventListener('abort', onAbort);
      };
      const handler = (event: MessageEvent<OutMsg>) => {
        const msg = event.data;
        if (!('id' in msg) || msg.id !== id) return;
        if (msg.type === 'token') options.onToken?.(msg.text);
        if (msg.type === 'done' || msg.type === 'error') {
          cleanup();
          this.pending.delete(id);
          if (msg.type === 'done') resolve(msg.text.trim());
          else reject(new Error(msg.message));
        }
      };
      this.pending.set(id, { reject, cleanup });
      options.signal?.addEventListener('abort', onAbort);
      worker.addEventListener('message', handler);
      worker.postMessage({ type: 'generate', id, messages, maxTokens: options.maxTokens, temperature: options.temperature });
    });
  }

  dispose(): Promise<void> {
    for (const p of this.pending.values()) {
      p.cleanup();
      p.reject(new Error('The local model was unloaded.'));
    }
    this.pending.clear();
    this.worker?.terminate();
    this.worker = null;
    return Promise.resolve();
  }
}
