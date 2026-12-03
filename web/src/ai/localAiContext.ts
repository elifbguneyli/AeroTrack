import { createContext, useContext } from 'react';
import type { DeviceReport } from './compat';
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
}

export const LocalAiContext = createContext<LocalAiApi | null>(null);

export function useLocalAi(): LocalAiApi {
  const ctx = useContext(LocalAiContext);
  if (!ctx) throw new Error('useLocalAi must be used inside <LocalAiProvider>.');
  return ctx;
}
