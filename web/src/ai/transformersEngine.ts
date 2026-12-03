/** Main-thread proxy for the Transformers.js worker (fallback model). */
import { MODELS } from './models';
import type { ChatMessage, GenerateOptions, LoadProgress, LocalEngine } from './types';

type OutMsg =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'error'; id?: number; message: string }
  | { type: 'token'; id: number; text: string }
  | { type: 'done'; id: number; text: string };

export class TransformersQwenEngine implements LocalEngine {
  readonly modelId = 'qwen2.5-0.5b' as const;
  private worker: Worker | null = null;
  private nextId = 1;

  constructor(readonly device: 'webgpu' | 'wasm') {}

  load(onProgress: (p: LoadProgress) => void, signal?: AbortSignal): Promise<void> {
    const worker = new Worker(new URL('./transformers.worker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;
    const expected = MODELS['qwen2.5-0.5b'].downloadBytes[this.device] ?? 0;
    return new Promise((resolve, reject) => {
      const fail = (message: string) => {
        worker.terminate();
        this.worker = null;
        reject(new Error(message));
      };
      signal?.addEventListener('abort', () => fail('Download cancelled.'));
      worker.onerror = (e) => fail(e.message || 'The model worker failed to start.');
      worker.onmessage = (event: MessageEvent<OutMsg>) => {
        const msg = event.data;
        if (msg.type === 'progress') {
          const total = Math.max(msg.total, expected);
          const phase = msg.loaded >= msg.total && msg.total >= expected * 0.98 ? 'initializing' : 'downloading';
          onProgress({ phase, loadedBytes: msg.loaded, totalBytes: total, fromCache: false });
        } else if (msg.type === 'ready') {
          resolve();
        } else if (msg.type === 'error' && msg.id === undefined) {
          fail(msg.message);
        }
      };
      worker.postMessage({ type: 'load', device: this.device });
    });
  }

  generate(messages: ChatMessage[], options: GenerateOptions): Promise<string> {
    const worker = this.worker;
    if (!worker) return Promise.reject(new Error('The local model is not loaded.'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const onAbort = () => worker.postMessage({ type: 'abort' });
      options.signal?.addEventListener('abort', onAbort);
      const handler = (event: MessageEvent<OutMsg>) => {
        const msg = event.data;
        if (!('id' in msg) || msg.id !== id) return;
        if (msg.type === 'token') options.onToken?.(msg.text);
        if (msg.type === 'done' || msg.type === 'error') {
          worker.removeEventListener('message', handler);
          options.signal?.removeEventListener('abort', onAbort);
          if (msg.type === 'done') resolve(msg.text.trim());
          else reject(new Error(msg.message));
        }
      };
      worker.addEventListener('message', handler);
      worker.postMessage({ type: 'generate', id, messages, maxTokens: options.maxTokens, temperature: options.temperature });
    });
  }

  dispose(): Promise<void> {
    this.worker?.terminate();
    this.worker = null;
    return Promise.resolve();
  }
}
