import type { ModelId } from './models';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GenerateOptions {
  maxTokens: number;
  temperature: number;
  onToken?: (text: string) => void;
  /** Called when a failed attempt is discarded and the request is retried after an engine restart. */
  onReset?: () => void;
  signal?: AbortSignal;
}

export interface LoadProgress {
  phase: 'downloading' | 'initializing';
  loadedBytes: number;
  totalBytes: number;
  fromCache: boolean;
}

/** A local inference engine. Implementations run entirely in the browser. */
export interface LocalEngine {
  readonly modelId: ModelId;
  readonly device: 'webgpu' | 'wasm';
  load(onProgress: (p: LoadProgress) => void, signal?: AbortSignal): Promise<void>;
  /** Generates a reply to the conversation. Resolves with the full text. */
  generate(messages: ChatMessage[], options: GenerateOptions): Promise<string>;
  dispose(): Promise<void>;
}

export type EngineStatus =
  | { state: 'idle' }
  | { state: 'downloading' | 'initializing'; modelId: ModelId; progress: LoadProgress; /** Shown while recovering a stalled engine. */ note?: string }
  | { state: 'ready'; modelId: ModelId; device: 'webgpu' | 'wasm' }
  | { state: 'error'; modelId: ModelId; message: string };

/** The engine's runtime (e.g. the WASM worker) failed after loading; the provider restarts it from the cache. */
export class EngineCrashedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineCrashedError';
  }
}
