import { createContext, useContext } from 'react';
import type { DeviceReport } from './compat';
import type { IntegrityState } from './integrity';
import type { ModelId } from './models';
import type { ChatMessage, EngineStatus, GenerateOptions } from './types';

export interface LocalAiApi {
  status: EngineStatus;
  device: DeviceReport | null;
  load: (modelId: ModelId) => Promise<void>;
  cancel: () => void;
  unload: () => Promise<void>;
  /** Unloads and deletes the downloaded model files from browser storage. */
  removeDownloaded: () => Promise<void>;
  generate: (messages: ChatMessage[], options: GenerateOptions) => Promise<string>;
  /** SHA-256 integrity of the cached Gemma model (ADR-0014 §2). Proposal mode needs 'verified'. */
  integrity: IntegrityState;
  /** Progress of a running local verification, or null. */
  verifyProgress: { loadedBytes: number; totalBytes: number } | null;
  /** Last verification error (not a mismatch; e.g. storage read failure), or null. */
  integrityError: string | null;
  /** Hashes the cached Gemma model locally. Never downloads anything. */
  verifyCached: () => Promise<void>;
}

export const LocalAiContext = createContext<LocalAiApi | null>(null);

export function useLocalAi(): LocalAiApi {
  const ctx = useContext(LocalAiContext);
  if (!ctx) throw new Error('useLocalAi must be used inside <LocalAiProvider>.');
  return ctx;
}
