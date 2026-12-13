/**
 * MOCKED tests for the WP-4 "Propose a change" panel: fetch is stubbed (no real functions, no GitHub) and the local
 * engine is a fake LocalAiApi whose generate() returns fixed text. No real inference runs here.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { PROPOSAL_MESSAGES } from '../ai/integrity';
import { releaseNoteProposal } from './proposalPrompt';
import { LocalAiContext, type LocalAiApi } from '../ai/localAiContext';
import { AuthContext, DEMO_AUTH, type AuthState } from '../auth/authContext';
import { createAgentApi, type StepUp } from './api';
import { DEFAULT_TARGET, ProposeChangePanel } from './ProposeChangePanel';

// Fixed fixture in the layout of web/src/content/how-it-works.json, so new live release notes cannot break these tests.
const BASE = `{
  "title": "How AeroTrack works",
  "intro": "Synthetic test fixture.",
  "sections": [
    {
      "heading": "Architecture in brief",
      "body": "Fixture section text."
    }
  ],
  "releaseNotes": [
    { "date": "2026-12-13", "text": "Added the How it works page." }
  ]
}
`;
const BASE_SHA = 'a'.repeat(40);
const HEAD_SHA = 'b'.repeat(40);
const MERGE_SHA = 'c'.repeat(40);
const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const HASH = 'd'.repeat(64);
const SEARCH = '{ "date": "2026-12-13", "text": "Added the How it works page." }';
const NOTE = '{ "date": "2026-12-14", "text": "Release note added through the Agent Console demo." }';
const MODEL_NOTE = '{"date": "2026-12-14", "text": "Release note added through the Agent Console demo."}';
const RESULT_TEXT = BASE.replace(SEARCH, `${SEARCH},\n    ${NOTE}`);

const server = vi.hoisted(() => ({
  calls: [] as { url: string; method: string; body: unknown; auth: string | null }[],
  checks: [] as { name: string; conclusion: string | null }[],
  mergeable: false,
  resultText: '',
  version: { app: 'aerotrack', commit: 'e'.repeat(40), context: 'production' } as Record<string, unknown>,
  failNext: null as null | { status: number; code: string; extra?: Record<string, unknown> },
}));

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': status < 400 ? 'application/json' : 'application/problem+json' } });
}

function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input);
  const method = init?.method ?? 'GET';
  const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
  const auth = new Headers(init?.headers).get('authorization');
  server.calls.push({ url, method, body, auth });
  if (url === '/version.json') return Promise.resolve(reply(server.version));
  if (server.failNext) {
    const f = server.failNext;
    server.failNext = null;
    return Promise.resolve(reply({ code: f.code, detail: 'Refused by the test server.', ...f.extra }, f.status));
  }
  const fn = url.replace('/.netlify/functions/', '').split('?')[0];
  switch (fn) {
    case 'agent-base': return Promise.resolve(reply({ baseSha: BASE_SHA, path: DEFAULT_TARGET, text: BASE }));
    case 'proposals': return Promise.resolve(reply({ id: ID, contentHash: HASH, results: [{ path: DEFAULT_TARGET, cls: 'A', baseText: BASE, text: server.resultText }] }, 201));
    case 'proposal-decide': return Promise.resolve(reply({ id: ID, status: 'APPROVED', approvedAt: '2026-12-13T10:00:00Z' }));
    case 'proposal-commit': return Promise.resolve(reply({ id: ID, status: 'PR_OPEN', prNumber: 42, headSha: HEAD_SHA, branch: `agent/app-${ID}` }));
    case 'proposal-status': return Promise.resolve(reply({ status: 'PR_OPEN', prNumber: 42, headSha: HEAD_SHA, mergeSha: null, checks: server.checks, mergeable: server.mergeable, headMoved: false }));
    case 'proposal-merge': return Promise.resolve(reply({ id: ID, status: 'MERGED', mergeSha: MERGE_SHA }));
    default: return Promise.resolve(reply({ code: 'not_found', detail: 'no route' }, 404));
  }
}

const SESSION = { access_token: ['test', 'token'].join('-') } as Session;
const FAKE_CLIENT = { auth: { getSession: async () => ({ data: { session: SESSION }, error: null }) } } as unknown as SupabaseClient;
const SUPER: AuthState = { ...DEMO_AUTH, status: 'signedIn', client: FAKE_CLIENT, session: SESSION, role: 'super_admin', aal: 'aal2' };

function fakeAi(over: Partial<LocalAiApi> = {}): LocalAiApi {
  return {
    status: { state: 'ready', modelId: 'gemma-4-e2b', device: 'webgpu' },
    device: null, load: vi.fn(), cancel: vi.fn(), unload: vi.fn(), removeDownloaded: vi.fn(),
    generate: vi.fn(async () => MODEL_NOTE),
    integrity: 'verified', verifyProgress: null, integrityError: null, verifyCached: vi.fn(),
    ...over,
  };
}

function renderPanel(auth: AuthState = SUPER, ai: LocalAiApi = fakeAi()) {
  render(
    <AuthContext.Provider value={auth}>
      <LocalAiContext.Provider value={ai}>
        <ProposeChangePanel busy={false} setBusy={() => {}} />
      </LocalAiContext.Provider>
    </AuthContext.Provider>,
  );
  return ai;
}

const fnCalls = (fn: string) => server.calls.filter((c) => c.url.startsWith(`/.netlify/functions/${fn}`));
const firstBody = (fn: string) => fnCalls(fn)[0]?.body;

async function loadAndGenerate(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Load file from main' }));
  await screen.findByText(/Loaded/);
  await user.type(screen.getByLabelText('Describe the change'), 'Add a release note for the demo');
  await user.click(screen.getByRole('button', { name: 'Generate proposal' }));
}

describe('ProposeChangePanel (mocked fetch and engine)', () => {
  beforeEach(() => {
    server.calls = [];
    server.checks = [{ name: 'build', conclusion: null }, { name: 'path-policy', conclusion: null }];
    server.mergeable = false;
    server.resultText = RESULT_TEXT;
    server.version = { app: 'aerotrack', commit: 'e'.repeat(40), context: 'production' };
    server.failNext = null;
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows only an explanation in demo mode and for a viewer (no controls)', () => {
    renderPanel(DEMO_AUTH);
    expect(screen.getByText(/demo mode/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('hides the controls from a viewer', () => {
    renderPanel({ ...SUPER, role: 'viewer' });
    expect(screen.getByText(/Only the owner \(super_admin\)/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('rejects Qwen: proposing is disabled with the reason and the engine is never called', async () => {
    const user = userEvent.setup();
    const ai = renderPanel(SUPER, fakeAi({ status: { state: 'ready', modelId: 'qwen2.5-0.5b', device: 'wasm' }, integrity: 'absent' }));
    await user.click(screen.getByRole('button', { name: 'Load file from main' }));
    expect(await screen.findByText(new RegExp(PROPOSAL_MESSAGES.engine.replace(/[().]/g, '\\$&')))).toBeInTheDocument();
    await user.type(screen.getByLabelText('Describe the change'), 'Add a note');
    expect(screen.getByRole('button', { name: 'Generate proposal' })).toBeDisabled();
    expect(ai.generate).not.toHaveBeenCalled();
  });

  it('rejects an unverified Gemma model', async () => {
    const user = userEvent.setup();
    const ai = renderPanel(SUPER, fakeAi({ integrity: 'unverified' }));
    await user.click(screen.getByRole('button', { name: 'Load file from main' }));
    expect(await screen.findByText(/Verify the cached Gemma model before creating code proposals/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Describe the change'), 'Add a note');
    expect(screen.getByRole('button', { name: 'Generate proposal' })).toBeDisabled();
    expect(ai.generate).not.toHaveBeenCalled();
  });

  it('shows an invalid proposal with its reason and never sends it', async () => {
    const user = userEvent.setup();
    renderPanel(SUPER, fakeAi({ generate: vi.fn(async () => 'Sure! Here is the JSON: {"summary":"x"}') }));
    await loadAndGenerate(user);
    expect(await screen.findByText(/no valid date/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send for server validation' })).toBeNull();
    expect(fnCalls('proposals')).toHaveLength(0);
  });

  it('builds a strict prompt with the base text, renders the diff, approves with the contentHash, merges after green checks and confirms the deploy', async () => {
    const user = userEvent.setup();
    const ai = renderPanel();
    await loadAndGenerate(user);

    const prompt = vi.mocked(ai.generate).mock.calls[0]?.[0] ?? [];
    expect(prompt[0]?.content).toMatch(/exactly one JSON object/);
    expect(prompt[0]?.content).toMatch(/one release note/);
    expect(prompt[1]?.content).not.toContain(BASE);

    const diff = await screen.findByLabelText(`Diff of ${DEFAULT_TARGET}`);
    expect(diff.textContent).toContain(`+     ${NOTE}`);
    expect(diff.textContent).toContain(`-     ${SEARCH}`);
    expect(screen.getByText('+2 −1 lines')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Send for server validation' }));
    expect(firstBody('proposals')).toEqual({ proposalText: releaseNoteProposal(MODEL_NOTE, BASE), baseSha: BASE_SHA });
    expect(fnCalls('proposals')[0]?.auth).toBe('Bearer test-token');

    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(firstBody('proposal-decide')).toEqual({ id: ID, decision: 'approve', contentHash: HASH });

    await user.click(await screen.findByRole('button', { name: 'Create pull request' }));
    expect(await screen.findByText(/Pull request #42/)).toBeInTheDocument();

    // Checks pending: merge disabled.
    await waitFor(() => expect(fnCalls('proposal-status').length).toBeGreaterThan(0));
    const mergeBtn = screen.getByRole('button', { name: 'Merge pull request' });
    expect(mergeBtn).toBeDisabled();
    // Checks green but the server does not yet report mergeable: still disabled (the server decides).
    server.checks = [{ name: 'build', conclusion: 'success' }, { name: 'path-policy', conclusion: 'success' }];
    await user.click(screen.getByRole('button', { name: 'Refresh checks' }));
    await waitFor(() => expect(screen.getByRole('list', { name: 'Checks on the pull request head' })).toHaveTextContent('path-policy: success'));
    expect(screen.getByRole('button', { name: 'Merge pull request' })).toBeDisabled();
    expect(fnCalls('proposal-merge')).toHaveLength(0);
    // mergeable true: enabled.
    server.mergeable = true;
    await user.click(screen.getByRole('button', { name: 'Refresh checks' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Merge pull request' })).toBeEnabled());

    server.version = { app: 'aerotrack', commit: MERGE_SHA, context: 'production', builtAt: '2026-12-13T00:00:00Z' };
    await user.click(screen.getByRole('button', { name: 'Merge pull request' }));
    expect(firstBody('proposal-merge')).toEqual({ id: ID });
    expect(await screen.findByText(`Deployed ${MERGE_SHA.slice(0, 7)}`)).toBeInTheDocument();
  });

  it('blocks approval when the server result differs from the local validation', async () => {
    const user = userEvent.setup();
    server.resultText = `${RESULT_TEXT}\n`;
    renderPanel();
    await loadAndGenerate(user);
    await user.click(await screen.findByRole('button', { name: 'Send for server validation' }));
    expect(await screen.findByText(/differs from the local validation/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });

  it('shows server problem codes (for example STALE) instead of continuing', async () => {
    const user = userEvent.setup();
    renderPanel();
    await loadAndGenerate(user);
    await user.click(await screen.findByRole('button', { name: 'Send for server validation' }));
    server.failNext = { status: 409, code: 'stale', extra: { status: 'STALE' } };
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/main has moved since this proposal.*\(stale\)/);
    expect(screen.queryByRole('button', { name: 'Create pull request' })).toBeNull();
  });

  it('shows a server policy failure (422) with its path and edit, and pipeline_disabled plainly', async () => {
    const user = userEvent.setup();
    renderPanel();
    await loadAndGenerate(user);
    server.failNext = { status: 422, code: 'search_ambiguous', extra: { path: DEFAULT_TARGET, editIndex: 0 } };
    await user.click(await screen.findByRole('button', { name: 'Send for server validation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(`Refused by the test server. [${DEFAULT_TARGET}, edit 1] (search_ambiguous)`);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    server.failNext = { status: 503, code: 'pipeline_disabled' };
    await user.click(screen.getByRole('button', { name: 'Send for server validation' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Pipeline disabled by the owner.'));
  });

  it('disables every action while offline', async () => {
    renderPanel();
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(await screen.findByText(/You are offline/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load file from main' })).toBeDisabled();
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
  });
});

describe('agent API client step-up adapter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('routes decide, commit and merge through the step-up helper, which retries once after aal2_required', async () => {
    let decideCalls = 0;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('proposal-decide')) {
        decideCalls += 1;
        return decideCalls === 1 ? reply({ code: 'aal2_required', detail: 'Two-step verification required.' }, 403) : reply({ id: ID, status: 'APPROVED' });
      }
      if (url.includes('proposal-commit')) return reply({ prNumber: 7, headSha: HEAD_SHA, prUrl: 'javascript:alert(1)' });
      return reply({ mergeSha: MERGE_SHA });
    }));
    const wrapped: string[] = [];
    // Same contract as useStepUp().callWithStepUp: on 403 aal2_required, prompt (here: assume verified) and retry once.
    const stepUp: StepUp = async (send) => {
      wrapped.push('call');
      const first = await send('test-token');
      if (first.status !== 403) return first;
      const body = (await first.clone().json()) as { code?: string };
      return body.code === 'aal2_required' ? send('test-token-aal2') : first;
    };
    const api = createAgentApi(async () => 'test-token', stepUp);
    expect(await api.decide(ID, 'approve', HASH)).toEqual({ status: 'APPROVED' });
    expect(decideCalls).toBe(2);
    expect(await api.commit(ID)).toEqual({ prNumber: 7, headSha: HEAD_SHA, prUrl: null }); // unsafe URL dropped
    expect(await api.merge(ID)).toEqual({ mergeSha: MERGE_SHA });
    expect(wrapped).toHaveLength(3);
  });

  it('rejects malformed responses instead of guessing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply({ mergeSha: 'not-a-sha' })));
    await expect(createAgentApi(async () => 't').merge(ID)).rejects.toMatchObject({ code: 'bad_response' });
  });
});
