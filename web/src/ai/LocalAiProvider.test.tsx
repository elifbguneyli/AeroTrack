/** MOCKED: watchdog and error handling of the local engine provider (no model runs). */
import { render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { LocalAiProvider } from './LocalAiProvider';
import { useLocalAi } from './localAiContext';
import type { LocalEngine } from './types';

const stuckEngine: LocalEngine = {
  modelId: 'qwen2.5-0.5b',
  device: 'wasm',
  load: async () => undefined,
  generate: () => new Promise<string>(() => undefined), // never responds
  dispose: async () => undefined,
};

function Probe({ onResult }: { onResult: (r: string) => void }) {
  const ai = useLocalAi();
  useEffect(() => {
    if (ai.status.state === 'idle' && ai.device) void ai.load('qwen2.5-0.5b');
    if (ai.status.state === 'ready') ai.generate([{ role: 'user', content: 'hi' }], { maxTokens: 5, temperature: 0 }).then(onResult, (e: Error) => onResult(`error: ${e.message}`));
  }, [ai, onResult]);
  return null;
}

it('cancels a generation that produces no output within the inactivity window', async () => {
  const results: string[] = [];
  render(
    <LocalAiProvider factory={async () => stuckEngine} inactivityMs={60}
      deviceCheck={async () => ({ webgpu: false, webgpuDetail: '', shaderF16: false, cacheApi: true, worker: true })}>
      <Probe onResult={(r) => results.push(r)} />
    </LocalAiProvider>,
  );
  await waitFor(() => expect(results[0]).toMatch(/error: The local model stopped responding/));
});
