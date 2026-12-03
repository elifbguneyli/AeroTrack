/** MOCKED: watchdog, crash detection and automatic recovery of the local engine provider (no model runs). */
import { render, waitFor } from '@testing-library/react';
import { useEffect, useRef } from 'react';
import { LocalAiProvider, type EngineFactory } from './LocalAiProvider';
import { useLocalAi } from './localAiContext';
import { EngineCrashedError, type LocalEngine } from './types';

const device = async () => ({ webgpu: false, webgpuDetail: '', shaderF16: false, cacheApi: true, worker: true });

function engine(generate: LocalEngine['generate']): LocalEngine {
  return { modelId: 'qwen2.5-0.5b', device: 'wasm', load: async () => undefined, generate, dispose: async () => undefined };
}

function Probe({ onResult, onReset }: { onResult: (r: string) => void; onReset?: () => void }) {
  const ai = useLocalAi();
  const started = useRef(false);
  useEffect(() => {
    if (ai.status.state === 'idle' && ai.device) void ai.load('qwen2.5-0.5b');
    if (ai.status.state === 'ready' && !started.current) {
      started.current = true;
      ai.generate([{ role: 'user', content: 'hi' }], { maxTokens: 5, temperature: 0, onReset }).then(onResult, (e: Error) => onResult(`error: ${e.message}`));
    }
  }, [ai, onResult, onReset]);
  return null;
}

function setup(factory: EngineFactory, onReset?: () => void) {
  const results: string[] = [];
  render(
    <LocalAiProvider factory={factory} inactivityMs={60} deviceCheck={device}>
      <Probe onResult={(r) => results.push(r)} onReset={onReset} />
    </LocalAiProvider>,
  );
  return results;
}

it('restarts a crashed engine from the cache and retries the request once', async () => {
  const factory = vi.fn<EngineFactory>()
    .mockResolvedValueOnce(engine(() => Promise.reject(new EngineCrashedError('RuntimeError: memory access out of bounds'))))
    .mockResolvedValueOnce(engine(async (_m, o) => { o.onToken?.('ok'); return 'ok after restart'; }));
  const onReset = vi.fn();
  const results = setup(factory, onReset);
  await waitFor(() => expect(results[0]).toBe('ok after restart'));
  expect(factory).toHaveBeenCalledTimes(2);
  expect(onReset).toHaveBeenCalledTimes(1);
});

it('detects a stalled engine with the watchdog, restarts it and retries', async () => {
  const factory = vi.fn<EngineFactory>()
    .mockResolvedValueOnce(engine(() => new Promise<string>(() => undefined))) // never responds
    .mockResolvedValueOnce(engine(async () => 'recovered'));
  const results = setup(factory);
  await waitFor(() => expect(results[0]).toBe('recovered'));
  expect(factory).toHaveBeenCalledTimes(2);
});

it('gives up with a clear error when the restarted engine also fails, and does not loop', async () => {
  const factory = vi.fn<EngineFactory>(async () => engine(() => new Promise<string>(() => undefined)));
  const results = setup(factory);
  await waitFor(() => expect(results[0]).toMatch(/error: The local model failed again after an automatic restart/));
  expect(factory).toHaveBeenCalledTimes(2);
});

it('does not restart on ordinary model errors', async () => {
  const factory = vi.fn<EngineFactory>(async () => engine(() => Promise.reject(new Error('Prompt too long'))));
  const results = setup(factory);
  await waitFor(() => expect(results[0]).toBe('error: Prompt too long'));
  expect(factory).toHaveBeenCalledTimes(1);
});
