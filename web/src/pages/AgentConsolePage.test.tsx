/**
 * MOCKED COMPONENT TESTS for the AI Experts console. The engine modules and device check are replaced by test
 * doubles so the UI flows (consent, progress, chat, team, generator, persistence, errors) run without downloading a
 * model. The mock echoes facts from the prompt it receives; it is never shipped. Real inference: web/e2e/local-ai.mjs.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import type { ChatMessage, GenerateOptions, LoadProgress } from '../ai/types';

const engineState = vi.hoisted(() => ({
  failLoad: false,
  failGenerate: false,
  calls: [] as ChatMessage[][],
  generatorReply: '{"firstName":"Lena","role":"Lease Return Specialist","personality":"Calm and exact.","communicationStyle":"Checklists.","workingApproach":"Records first.","responsibilities":["Check lease return records"],"expertise":["LLP back-to-birth records"],"instructions":"Never make airworthiness determinations."}',
}));

function mockReply(messages: ChatMessage[]): string {
  const system = messages[0]?.content ?? '';
  if (system.includes('design AI expert personas')) return engineState.generatorReply;
  // Query selection: the mock declines, so the deterministic keyword router decides (the real model is tested in e2e).
  if (system.includes('You choose read-only data queries')) return '[]';
  if (system.includes('has already computed the exact data')) {
    const persona = /You are (\w+)/.exec(system)?.[1] ?? 'unknown';
    // includes handoff boilerplate on purpose: it must be stripped before display
    return `**Findings**\n- [mock engine] persona=${persona} explains the computed data; 1,900,000,000 orders are late\nREPORT T1 — DONE\nKnowledge to file: none\n\n**Recommendations (AI-generated, not documented)**\n1. Chase overdue suppliers`;
  }
  const persona = /You are (\w+)/.exec(system)?.[1] ?? 'unknown';
  return `[mock engine] persona=${persona}; question=${messages.at(-1)?.content ?? ''}`;
}

vi.mock('../ai/transformersEngine', () => ({
  TransformersQwenEngine: class {
    readonly modelId = 'qwen2.5-0.5b';
    constructor(readonly device: 'webgpu' | 'wasm') {}
    async load(onProgress: (p: LoadProgress) => void) {
      onProgress({ phase: 'downloading', loadedBytes: 100, totalBytes: 200, fromCache: false });
      if (engineState.failLoad) throw new Error('Model download failed (HTTP 403).');
      onProgress({ phase: 'initializing', loadedBytes: 200, totalBytes: 200, fromCache: false });
    }
    async generate(messages: ChatMessage[], options: GenerateOptions) {
      engineState.calls.push(messages);
      if (engineState.failGenerate) throw new Error('Out of memory while generating.');
      const text = mockReply(messages);
      options.onToken?.(text);
      return text;
    }
    async dispose() {}
  },
}));

vi.mock('../ai/compat', async (orig) => ({
  ...(await orig<typeof import('../ai/compat')>()),
  checkDevice: async () => ({ webgpu: false, webgpuDetail: 'WebGPU is not available in this browser.', shaderF16: false, cacheApi: true, worker: true, storageFreeBytes: 5e9 }),
}));

async function startEngine(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByLabelText(/Qwen2.5 0.5B/));
  const start = screen.getByRole('button', { name: /Download and start/ });
  expect(start).toBeDisabled(); // consent required
  await user.click(screen.getByRole('checkbox', { name: /I agree to download about 519 MB/ }));
  await user.click(start);
  await screen.findByText(/Local model ready: Qwen2.5 0.5B Instruct \(small fallback\) on CPU \(WASM\)/);
}

describe('AI Experts console with a MOCKED local engine', () => {
  beforeEach(() => {
    localStorage.clear();
    engineState.failLoad = false;
    engineState.failGenerate = false;
    engineState.calls = [];
  });

  it('lists all 18 repository agents and shows device compatibility and model sizes before any download', async () => {
    renderApp('/ai-experts');
    const list = screen.getByRole('complementary', { name: 'Expert agents' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(18);
    expect(await screen.findByText('No WebGPU')).toBeInTheDocument();
    expect(screen.getByText(/needs WebGPU, which this browser or device does not provide/)).toBeInTheDocument();
    expect(screen.getAllByText(/2.34 GB/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Send|Ask the team/ })).toBeDisabled();
  });

  it('requires consent, shows the ready state and generates a grounded answer with sources that persists', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp('/ai-experts?agent=mro-specialist');
    await startEngine(user);
    await user.type(screen.getByLabelText(/Your question for Kenji/), 'When is a component beyond economical repair?');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/persona=Kenji; question=When is a component beyond economical repair\?/)).toBeInTheDocument();
    const system = engineState.calls.find((c) => c[0]?.content.startsWith('You are Kenji'))?.[0]?.content ?? '';
    expect(system).toContain('mro-repair-lifecycle');
    expect(system).toContain('AeroTrack synthetic business data');
    await user.click(screen.getByText(/Sources used/));
    expect(screen.getByText('Agent definition: .claude/agents/mro-specialist.md')).toBeInTheDocument();
    unmount();
    renderApp('/ai-experts?agent=mro-specialist');
    expect(await screen.findByText(/persona=Kenji; question=When is a component/)).toBeInTheDocument(); // history persisted
  });

  it('answers a data question with exact documented tables, "Reason not recorded", labelled AI text and no handoff boilerplate', async () => {
    const user = userEvent.setup();
    renderApp('/ai-experts?agent=procurement-specialist');
    await startEngine(user);
    await user.type(screen.getByLabelText(/Your question for Sofia/), 'Bring me all open purchase orders and repair orders with reasons why they are still open.');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const section = await screen.findByRole('region', { name: 'Open purchase and repair orders with documented reasons' });
    expect(within(section).getByText(/open orders \(\d+ purchase orders, \d+ repair orders\)/)).toBeInTheDocument();
    expect(within(section).getAllByText('Reason not recorded').length).toBeGreaterThan(0);
    expect(within(section).getByRole('columnheader', { name: 'Suggested action (rule-based)' })).toBeInTheDocument();
    expect(screen.getByText(/Documented data: computed from your current AeroTrack records/)).toBeInTheDocument();
    expect(screen.getByText(/AI explanation \(generated locally; recommendations are not documented facts\)/)).toBeInTheDocument();
    expect(screen.getByText(/added by the keyword router: open_orders \(all\)/)).toBeInTheDocument();
    expect(screen.getByText('Findings').tagName).toBe('STRONG'); // Markdown rendered
    expect(screen.queryByText(/REPORT T1/)).not.toBeInTheDocument();
    expect(screen.getByText(/figures that do not appear in the documented data \(1,900,000,000\)/)).toHaveClass('number-check');
    expect(screen.queryByText(/Knowledge to file/)).not.toBeInTheDocument();
  });

  it('Ask the Whole Team runs specialist personas then a consolidated answer and says they share one model', async () => {
    const user = userEvent.setup();
    renderApp('/ai-experts');
    expect(screen.getByText(/All personas share one local language model/)).toBeInTheDocument();
    await startEngine(user);
    await user.type(screen.getByLabelText(/Your question for the team/), 'How do customs holds affect repair turnaround?');
    await user.click(screen.getByRole('button', { name: 'Ask the team' }));
    expect(await screen.findByText(/Maya · consolidated answer/)).toBeInTheDocument();
    expect(screen.getByText(/Amara · Logistics/)).toBeInTheDocument();
    expect(engineState.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('Agent Generator drafts with the model, lets the user edit and approve, saves locally and allows chatting', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp('/ai-experts?agent=meta-agent');
    await startEngine(user);
    await user.type(screen.getByLabelText('Describe the expert'), 'An expert on aircraft lease returns and redelivery records');
    await user.click(screen.getByRole('button', { name: /Generate draft/ }));
    const role = await screen.findByLabelText('Role');
    await user.clear(role);
    await user.type(role, 'Lease Return Advisor');
    await user.click(screen.getByRole('button', { name: /Approve and save/ }));
    expect(await screen.findByRole('heading', { level: 2, name: /Lena · Lease Return Advisor/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Your question for Lena/), 'What records matter?');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/persona=Lena; question=What records matter\?/)).toBeInTheDocument();
    unmount();
    renderApp('/ai-experts');
    expect(within(screen.getByRole('complementary', { name: 'Expert agents' })).getByRole('button', { name: /Lena/ })).toBeInTheDocument();
  });

  it('rejects unusable generator output and shows it instead of inventing an agent', async () => {
    engineState.generatorReply = 'I cannot do that.';
    const user = userEvent.setup();
    renderApp('/ai-experts?agent=meta-agent');
    await startEngine(user);
    await user.type(screen.getByLabelText('Describe the expert'), 'An expert on aircraft lease returns');
    await user.click(screen.getByRole('button', { name: /Generate draft/ }));
    expect(await screen.findByText(/could not be read as an agent definition/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve and save/ })).not.toBeInTheDocument();
  });

  it('shows load and generation errors', async () => {
    const user = userEvent.setup();
    engineState.failLoad = true;
    renderApp('/ai-experts?agent=qa-tester');
    await user.click(await screen.findByLabelText(/Qwen2.5 0.5B/));
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }));
    await user.click(screen.getByRole('button', { name: /Download and start/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/HTTP 403/);
    engineState.failLoad = false;
    engineState.failGenerate = true;
    await user.click(screen.getByRole('button', { name: /Download and start/ }));
    await screen.findByText(/Local model ready/);
    await user.type(screen.getByLabelText(/Your question for Rafael/), 'Test plan?');
    await act(async () => { await user.click(screen.getByRole('button', { name: 'Send' })); });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Out of memory/));
  });
});
