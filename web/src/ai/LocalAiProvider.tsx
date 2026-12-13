/**
 * Owns the single local engine for the session: consent-gated load, progress, status and generation.
 * Engines are created lazily, so nothing is downloaded until the user clicks "Download and start".
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { checkDevice, deviceFor, type DeviceReport } from './compat';
import { deleteCached } from './download';
import { deleteIntegrityMarker, readIntegrity, verifyCachedModel, type HasherFactory, type IntegrityState } from './integrity';
import { GEMMA_URL, MODELS, type ModelId } from './models';
import { LocalAiContext, type LocalAiApi } from './localAiContext';
import { EngineCrashedError, type ChatMessage, type EngineStatus, type GenerateOptions, type LocalEngine } from './types';

export type EngineFactory = (modelId: ModelId, device: 'webgpu' | 'wasm') => Promise<LocalEngine>;

const defaultFactory: EngineFactory = async (modelId, device) => {
  if (modelId === 'gemma-4-e2b') {
    const { LiteRtGemmaEngine } = await import('./litertEngine');
    return new LiteRtGemmaEngine();
  }
  const { TransformersQwenEngine } = await import('./transformersEngine');
  return new TransformersQwenEngine(device);
};

export const INACTIVITY_MS = 4 * 60_000;

export function LocalAiProvider({ children, factory = defaultFactory, deviceCheck = checkDevice, inactivityMs = INACTIVITY_MS, cacheStorage, hasherFactory }: {
  children: ReactNode;
  factory?: EngineFactory;
  deviceCheck?: () => Promise<DeviceReport>;
  /** Cancel a generation when no output arrives for this long (CPU prefill of long prompts can take minutes). */
  inactivityMs?: number;
  /** Test seams for the integrity check (default: the browser Cache API and the hash worker). */
  cacheStorage?: CacheStorage;
  hasherFactory?: HasherFactory;
}) {
  const [status, setStatus] = useState<EngineStatus>({ state: 'idle' });
  const [device, setDevice] = useState<DeviceReport | null>(null);
  const [integrity, setIntegrity] = useState<IntegrityState>('absent');
  const [verifyProgress, setVerifyProgress] = useState<{ loadedBytes: number; totalBytes: number } | null>(null);
  const [integrityError, setIntegrityError] = useState<string | null>(null);
  const storage = cacheStorage ?? globalThis.caches;

  const refreshIntegrity = useCallback(async () => {
    try {
      setIntegrity(await readIntegrity(storage));
    } catch {
      setIntegrity('unverified');
    }
  }, [storage]);

  useEffect(() => {
    let alive = true;
    readIntegrity(storage).then((state) => alive && setIntegrity(state), () => alive && setIntegrity('unverified'));
    return () => {
      alive = false;
    };
  }, [storage]);
  const engineRef = useRef<LocalEngine | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const loadedRef = useRef<{ modelId: ModelId; device: 'webgpu' | 'wasm' } | null>(null);
  const recoveringRef = useRef<Promise<LocalEngine> | null>(null);

  useEffect(() => {
    let alive = true;
    void deviceCheck().then((d) => alive && setDevice(d));
    return () => {
      alive = false;
    };
  }, [deviceCheck]);

  useEffect(() => () => {
    abortRef.current?.abort();
    void engineRef.current?.dispose();
  }, []);

  const load = useCallback(async (modelId: ModelId) => {
    const report = device ?? (await deviceCheck());
    const target = deviceFor(modelId, report);
    if (!target) {
      setStatus({ state: 'error', modelId, message: `${MODELS[modelId].label} needs WebGPU, which this browser or device does not provide.` });
      return;
    }
    abortRef.current?.abort();
    await engineRef.current?.dispose();
    engineRef.current = null;
    const controller = new AbortController();
    abortRef.current = controller;
    const total = MODELS[modelId].downloadBytes[target] ?? 0;
    setStatus({ state: 'downloading', modelId, progress: { phase: 'downloading', loadedBytes: 0, totalBytes: total, fromCache: false } });
    try {
      const engine = await factory(modelId, target);
      await engine.load((progress) => setStatus({ state: progress.phase, modelId, progress }), controller.signal);
      engineRef.current = engine;
      loadedRef.current = { modelId, device: target };
      setStatus({ state: 'ready', modelId, device: engine.device });
    } catch (error) {
      setStatus({ state: 'error', modelId, message: error instanceof Error ? error.message : String(error) });
    }
    if (modelId === 'gemma-4-e2b') await refreshIntegrity();
  }, [device, deviceCheck, factory, refreshIntegrity]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const unload = useCallback(async () => {
    abortRef.current?.abort();
    await engineRef.current?.dispose();
    engineRef.current = null;
    setStatus({ state: 'idle' });
  }, []);

  const removeDownloaded = useCallback(async () => {
    await unload();
    await deleteCached(GEMMA_URL, storage).catch(() => false);
    await deleteIntegrityMarker(storage).catch(() => undefined);
    try {
      await globalThis.caches?.delete('transformers-cache');
    } catch {
      /* optional */
    }
    setIntegrityError(null);
    await refreshIntegrity();
  }, [unload, storage, refreshIntegrity]);

  const verifyingRef = useRef(false);
  const verifyCached = useCallback(async () => {
    if (verifyingRef.current) return;
    verifyingRef.current = true;
    setIntegrityError(null);
    setIntegrity('verifying');
    setVerifyProgress({ loadedBytes: 0, totalBytes: MODELS['gemma-4-e2b'].downloadBytes.webgpu ?? 0 });
    try {
      let lastPct = -1;
      const result = await verifyCachedModel({
        cacheStorage: storage,
        hasherFactory,
        onProgress: (loadedBytes, totalBytes) => {
          const pct = Math.floor((loadedBytes / (totalBytes || 1)) * 100);
          if (pct !== lastPct) {
            lastPct = pct; // at most ~100 renders for 2.34 GB
            setVerifyProgress({ loadedBytes, totalBytes });
          }
        },
      });
      setIntegrity(result.state);
      // Unknown bytes must not stay in the runtime: unload a Gemma engine that was started before the check.
      if (result.state === 'mismatch' && loadedRef.current?.modelId === 'gemma-4-e2b') await unload();
    } catch (error) {
      setIntegrityError(error instanceof Error ? error.message : String(error));
      await refreshIntegrity();
    } finally {
      setVerifyProgress(null);
      verifyingRef.current = false;
    }
  }, [storage, hasherFactory, refreshIntegrity, unload]);

  /** One attempt with the inactivity watchdog. Rejects with EngineCrashedError on a crash or stall. */
  const attempt = useCallback(async (engine: LocalEngine, messages: ChatMessage[], options: GenerateOptions) => {
    const controller = new AbortController();
    const outer = options.signal;
    const onOuterAbort = () => controller.abort();
    outer?.addEventListener('abort', onOuterAbort);
    let stalled = false;
    let timer = setTimeout(() => { stalled = true; controller.abort(); }, inactivityMs);
    const bump = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { stalled = true; controller.abort(); }, inactivityMs);
    };
    try {
      const run = engine.generate(messages, { ...options, signal: controller.signal, onToken: (t) => { bump(); options.onToken?.(t); } });
      const aborted = new Promise<never>((_, reject) => controller.signal.addEventListener('abort', () => reject(stalled
        ? new EngineCrashedError(`The local model stopped responding (no output for ${Math.round(inactivityMs / 1000)} seconds).`)
        : new Error('Generation stopped.'))));
      aborted.catch(() => undefined); // only observed through the race below
      return await Promise.race([run, aborted]);
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener('abort', onOuterAbort);
    }
  }, [inactivityMs]);

  /** Restarts the loaded model from browser storage (no re-download) after a crash or stall. Shared by callers. */
  const recover = useCallback((failed: LocalEngine, reason: string): Promise<LocalEngine> => {
    recoveringRef.current ??= (async () => {
      const loaded = loadedRef.current;
      if (!loaded) throw new Error('No model to restart.');
      const note = `Restarting the local model after it stopped responding (${reason}). Loading from browser storage…`;
      const total = MODELS[loaded.modelId].downloadBytes[loaded.device] ?? 0;
      setStatus({ state: 'initializing', modelId: loaded.modelId, note, progress: { phase: 'initializing', loadedBytes: total, totalBytes: total, fromCache: true } });
      await failed.dispose().catch(() => undefined);
      if (engineRef.current === failed) engineRef.current = null;
      try {
        const engine = await factory(loaded.modelId, loaded.device);
        await engine.load((progress) => setStatus({ state: progress.phase, modelId: loaded.modelId, progress, note }));
        engineRef.current = engine;
        setStatus({ state: 'ready', modelId: loaded.modelId, device: engine.device });
        return engine;
      } catch (error) {
        setStatus({ state: 'error', modelId: loaded.modelId, message: `Automatic restart failed: ${error instanceof Error ? error.message : String(error)}` });
        throw error;
      }
    })().finally(() => {
      recoveringRef.current = null;
    });
    return recoveringRef.current;
  }, [factory]);

  const generate = useCallback(async (messages: ChatMessage[], options: GenerateOptions) => {
    const engine = recoveringRef.current ? await recoveringRef.current : engineRef.current;
    if (!engine) throw new Error('Start the local model first.');
    try {
      return await attempt(engine, messages, options);
    } catch (error) {
      if (!(error instanceof EngineCrashedError) || options.signal?.aborted) throw error;
      // Safe recovery: restart the engine once from the cache and retry this request once.
      const fresh = await recover(engine, error.message);
      options.onReset?.();
      try {
        return await attempt(fresh, messages, options);
      } catch (retryError) {
        if (retryError instanceof EngineCrashedError) {
          throw new Error(`The local model failed again after an automatic restart: ${retryError.message} Try a shorter question, or unload and restart the model.`);
        }
        throw retryError;
      }
    }
  }, [attempt, recover]);

  const api = useMemo<LocalAiApi>(
    () => ({ status, device, load, cancel, unload, removeDownloaded, generate, integrity, verifyProgress, integrityError, verifyCached }),
    [status, device, load, cancel, unload, removeDownloaded, generate, integrity, verifyProgress, integrityError, verifyCached],
  );
  return <LocalAiContext.Provider value={api}>{children}</LocalAiContext.Provider>;
}
