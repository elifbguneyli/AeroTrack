import type { ModelId } from './models';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GenerateOptions {
  maxTokens: number;
  temperature: number;
  onToken?: (text: string) => void;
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
  | { state: 'downloading' | 'initializing'; modelId: ModelId; progress: LoadProgress }
  | { state: 'ready'; modelId: ModelId; device: 'webgpu' | 'wasm' }
  | { state: 'error'; modelId: ModelId; message: string };
