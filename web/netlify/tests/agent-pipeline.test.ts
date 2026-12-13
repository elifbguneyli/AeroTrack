// @vitest-environment node
// Agent change pipeline (WP-4 server half): authorization, policy, approval binding, exact bytes, SHA-pinned merge.
// Mocked Supabase and GitHub (pipeline-fakes.ts); no network.
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM function module without type declarations
import { handleAgentBase } from '../functions/agent-base.mjs';
// @ts-expect-error plain ESM function module without type declarations
import { handleProposals } from '../functions/proposals.mjs';
// @ts-expect-error plain ESM function module without type declarations
import { handleDecide } from '../functions/proposal-decide.mjs';
// @ts-expect-error plain ESM function module without type declarations
import { handleCommit } from '../functions/proposal-commit.mjs';
// @ts-expect-error plain ESM function module without type declarations
import { handleStatus } from '../functions/proposal-status.mjs';
// @ts-expect-error plain ESM function module without type declarations
import { handleMerge } from '../functions/proposal-merge.mjs';
// @ts-expect-error plain ESM function module without type declarations
import { createGithub, evaluateChecks } from '../functions/_shared/github.mjs';
import { ENV, ORIGIN, TOKENS, fakeGithub, fakeSupabase } from './pipeline-fakes';

const PATH = 'web/src/content/how-it-works.json';
const BASE_TEXT = JSON.stringify({ title: 'How It Works', releaseNotes: ['Local AI runs in your browser.'] }, null, 2) + '\n';
const proposal = (edits: unknown[] = [{ path: PATH, search: '"Local AI runs in your browser."', replace: '"Local AI runs in your browser.",\n    "Holiday warnings show their data source."' }]) =>
  JSON.stringify({ summary: 'Add a release note', rationale: 'Synthetic example.', risk: 'low', edits });

type Handler = (req: Request, deps: Record<string, unknown>) => Promise<Response>;
function world(opts: { pipelineOn?: boolean; env?: Record<string, string> } = {}) {
  const db = fakeSupabase({ pipelineOn: opts.pipelineOn });
  const gh = fakeGithub({ [PATH]: BASE_TEXT, '.github/workflows/ci.yml': 'name: CI\n' });
  const deps = { env: opts.env ?? ENV, createClient: db.createClient, fetch: gh.fetch };
  async function call(handler: Handler, method: string, fn: string, o: { token?: string; body?: unknown; query?: string } = {}) {
    const headers: Record<string, string> = { origin: ORIGIN };
    if (o.token ?? TOKENS.aal2) headers.authorization = `Bearer ${o.token ?? TOKENS.aal2}`;
    const res = await handler(new Request(`${ORIGIN}/.netlify/functions/${fn}${o.query ?? ''}`, { method, headers, body: o.body === undefined ? undefined : JSON.stringify(o.body) }), deps);
    return { status: res.status, json: (await res.json()) as Record<string, unknown> };
  }
  const create = (o: { text?: string; token?: string } = {}) =>
    call(handleProposals, 'POST', 'proposals', { token: o.token, body: { proposalText: o.text ?? proposal(), baseSha: gh.mainSha } });
  const decide = (id: string, decision: string, contentHash: string | undefined, token?: string) =>
    call(handleDecide, 'POST', 'proposal-decide', { token, body: { id, decision, ...(contentHash ? { contentHash } : {}) } });
  const commit = (id: string, token?: string) => call(handleCommit, 'POST', 'proposal-commit', { token, body: { id } });
  const merge = (id: string, token?: string) => call(handleMerge, 'POST', 'proposal-merge', { token, body: { id } });
  const status = (id: string) => call(handleStatus, 'GET', 'proposal-status', { query: `?id=${id}` });
  const row = (id: string) => db.tables.agent_proposals.find((r) => r.id === id) as Record<string, unknown>;
  /** Proposal created, approved and committed; returns ids. */
  async function toPrOpen() {
    const c = await create();
    const id = c.json.id as string;
    expect((await decide(id, 'approve', c.json.contentHash as string)).status).toBe(200);
    const k = await commit(id);
    expect(k.status).toBe(200);
    return { id, hash: c.json.contentHash as string, pr: k.json.prNumber as number, head: k.json.headSha as string, created: c.json };
  }
  return { db, gh, deps, call, create, decide, commit, merge, status, row, toPrOpen };
}

describe('authorization and kill switch', () => {
  const cases: [string, Handler, string, string, unknown, string][] = [
    ['agent-base', handleAgentBase, 'GET', 'agent-base', undefined, `?path=${PATH}`],
    ['proposals', handleProposals, 'POST', 'proposals', { proposalText: proposal(), baseSha: 'a'.repeat(40) }, ''],
    ['proposal-decide', handleDecide, 'POST', 'proposal-decide', { id: '00000000-0000-4000-8000-000000000001', decision: 'reject' }, ''],
    ['proposal-commit', handleCommit, 'POST', 'proposal-commit', { id: '00000000-0000-4000-8000-000000000001' }, ''],
    ['proposal-status', handleStatus, 'GET', 'proposal-status', undefined, '?id=00000000-0000-4000-8000-000000000001'],
    ['proposal-merge', handleMerge, 'POST', 'proposal-merge', { id: '00000000-0000-4000-8000-000000000001' }, ''],
  ];

  it.each(cases)('%s: a viewer gets 403 and an anonymous caller 401', async (_n, handler, method, fn, body, query) => {
    const w = world();
    expect((await w.call(handler, method, fn, { token: TOKENS.viewer, body, query })).status).toBe(403);
    const anon = await handler(new Request(`${ORIGIN}/.netlify/functions/${fn}${query}`, { method, headers: { origin: ORIGIN } }), w.deps);
    expect(anon.status).toBe(401);
  });

  it('approve, reject, commit and merge need aal2; propose and read accept aal1', async () => {
    const w = world();
    const c = await w.create({ token: TOKENS.aal1 });
    expect(c.status).toBe(201);
    const id = c.json.id as string;
    const hash = c.json.contentHash as string;
    for (const r of [await w.decide(id, 'approve', hash, TOKENS.aal1), await w.decide(id, 'reject', undefined, TOKENS.aal1), await w.commit(id, TOKENS.aal1), await w.merge(id, TOKENS.aal1)]) {
      expect(r.status).toBe(403);
      expect(r.json.code).toBe('aal2_required');
    }
    expect(w.row(id).status).toBe('PENDING');
    expect((await w.call(handleProposals, 'GET', 'proposals', { token: TOKENS.aal1, query: `?id=${id}` })).status).toBe(200);
    expect((await w.call(handleStatus, 'GET', 'proposal-status', { token: TOKENS.aal1, query: `?id=${id}` })).status).toBe(200);
  });

  it.each([['switch off in the database', { pipelineOn: false }], ['AGENT_PIPELINE_ENABLED not true', { env: { ...ENV, AGENT_PIPELINE_ENABLED: 'yes' } }]])(
    'pipeline disabled (%s) returns 503 pipeline_disabled on every function', async (_n, opts) => {
      const w = world(opts);
      for (const [, handler, method, fn, body, query] of cases) {
        const r = await w.call(handler, method, fn, { body, query });
        expect([r.status, r.json.code]).toEqual([503, 'pipeline_disabled']);
      }
      expect(w.gh.calls).toHaveLength(0);
    });

  it('missing GitHub configuration returns 503 not_configured', async () => {
    const w = world({ env: { ...ENV, GITHUB_TOKEN: '' } });
    const r = await w.create();
    expect([r.status, r.json.code]).toEqual([503, 'not_configured']);
  });

  it('rejects unknown body fields and the wrong method', async () => {
    const w = world();
    const r = await w.call(handleCommit, 'POST', 'proposal-commit', { body: { id: '00000000-0000-4000-8000-000000000001', branch: 'main' } });
    expect([r.status, r.json.code]).toEqual([400, 'bad_request']);
    expect((await w.call(handleMerge, 'GET', 'proposal-merge')).status).toBe(405);
  });
});

describe('agent-base and proposals: policy at the server', () => {
  it('agent-base returns the file at the main head SHA', async () => {
    const w = world();
    const r = await w.call(handleAgentBase, 'GET', 'agent-base', { query: `?path=${PATH}` });
    expect(r.json).toEqual({ baseSha: w.gh.mainSha, path: PATH, text: BASE_TEXT });
  });

  it.each([['web/netlify/functions/me.mjs', 403], ['web/shared/agentpolicy.mjs', 403], ['web/src/ai/prompts.ts', 403], ['web/src/pages/dashboard.tsx', 403],
    ['.github/workflows/ci.yml', 400], ['web/src/pages/Dashboard.tsx', 400]])(
    'agent-base refuses %s (not Class A / A+)', async (path, expected) => {
      const w = world();
      expect((await w.call(handleAgentBase, 'GET', 'agent-base', { query: `?path=${path}` })).status).toBe(expected);
      expect(w.gh.calls).toHaveLength(0);
    });

  it('agent-base refuses a traversal path', async () => {
    const w = world();
    expect((await w.call(handleAgentBase, 'GET', 'agent-base', { query: '?path=docs/../CLAUDE.md' })).status).toBe(400);
  });

  it('a Class C path in a proposal is rejected with 422 and stores nothing', async () => {
    const w = world();
    const r = await w.create({ text: proposal([{ path: 'web/netlify/functions/me.mjs', search: 'export async function', replace: 'export function' }]) });
    expect([r.status, r.json.code]).toEqual([422, 'class_c_denied']);
    expect(w.db.tables.agent_proposals).toHaveLength(0);
    expect(w.db.tables.audit_events.map((e) => e.action)).toEqual(['proposal.validation_failed']);
  });

  it('re-validates on the server: a search that does not match the file at baseSha is refused', async () => {
    const w = world();
    const r = await w.create({ text: proposal([{ path: PATH, search: '"not in the file at all"', replace: '"x"' }]) });
    expect([r.status, r.json.code]).toEqual([422, 'search_not_found']);
  });

  it('stores a PENDING row bound to a content hash and returns the server-computed results', async () => {
    const w = world();
    const r = await w.create();
    expect(r.status).toBe(201);
    expect(r.json.contentHash).toMatch(/^[0-9a-f]{64}$/);
    const results = r.json.results as { path: string; cls: string; baseText: string; text: string }[];
    expect(results[0]).toMatchObject({ path: PATH, cls: 'A', baseText: BASE_TEXT });
    expect(results[0].text).toContain('Holiday warnings show their data source.');
    expect(w.row(r.json.id as string)).toMatchObject({ status: 'PENDING', base_sha: w.gh.mainSha, content_hash: r.json.contentHash, created_by: expect.any(String) });
  });

  it('refuses a proposal made on an old base (base_moved)', async () => {
    const w = world();
    const old = w.gh.mainSha;
    w.gh.advanceMain();
    const r = await w.call(handleProposals, 'POST', 'proposals', { body: { proposalText: proposal(), baseSha: old } });
    expect([r.status, r.json.code]).toEqual([409, 'base_moved']);
  });
});

describe('approval binding', () => {
  it('approve with the wrong contentHash returns 409 and leaves the row PENDING', async () => {
    const w = world();
    const c = await w.create();
    const r = await w.decide(c.json.id as string, 'approve', '0'.repeat(64));
    expect([r.status, r.json.code]).toEqual([409, 'approval_mismatch']);
    expect(w.row(c.json.id as string).status).toBe('PENDING');
  });

  it('approve with the right hash records reviewer and time; a second approve conflicts', async () => {
    const w = world();
    const c = await w.create();
    const id = c.json.id as string;
    expect((await w.decide(id, 'approve', c.json.contentHash as string)).status).toBe(200);
    expect(w.row(id)).toMatchObject({ status: 'APPROVED', approved_by: expect.any(String), approved_at: expect.any(String) });
    expect((await w.decide(id, 'approve', c.json.contentHash as string)).status).toBe(409);
  });

  it('approve after main moved returns STALE and marks the row', async () => {
    const w = world();
    const c = await w.create();
    w.gh.advanceMain();
    const r = await w.decide(c.json.id as string, 'approve', c.json.contentHash as string);
    expect([r.status, r.json.code, r.json.status]).toEqual([409, 'stale', 'STALE']);
    expect(w.row(c.json.id as string).status).toBe('STALE');
  });

  it('commit after main moved returns STALE and writes nothing', async () => {
    const w = world();
    const c = await w.create();
    const id = c.json.id as string;
    await w.decide(id, 'approve', c.json.contentHash as string);
    w.gh.advanceMain();
    const r = await w.commit(id);
    expect([r.status, r.json.status]).toEqual([409, 'STALE']);
    expect(w.gh.calls.filter((x) => x.method !== 'GET')).toHaveLength(0);
  });

  it('commit needs an APPROVED row', async () => {
    const w = world();
    const c = await w.create();
    expect((await w.commit(c.json.id as string)).status).toBe(409);
  });
});

describe('commit writes exactly the approved bytes', () => {
  it('creates agent/app-<id> from baseSha, writes the stored text, opens a PR and records pr and head', async () => {
    const w = world();
    const { id, pr, head, created } = await w.toPrOpen();
    const text = (created.results as { text: string }[])[0].text;
    expect(w.gh.refs.get(`agent/app-${id}`)).toBe(head);
    expect(w.gh.commits.get(head)?.get(PATH)).toBe(text);
    expect(w.gh.commits.get(w.gh.mainSha)?.get(PATH)).toBe(BASE_TEXT); // main untouched
    const put = w.gh.calls.find((x) => x.method === 'PUT' && x.path.startsWith('/contents/'));
    expect(Buffer.from(String(put?.body?.content), 'base64').toString('utf8')).toBe(text);
    expect(put?.body?.branch).toBe(`agent/app-${id}`);
    expect(w.gh.calls.some((x) => x.method === 'POST' && x.path === '/git/refs' && x.body?.sha === w.gh.mainSha)).toBe(true);
    expect(w.row(id)).toMatchObject({ status: 'PR_OPEN', pr_number: pr, head_sha: head });
    expect(w.gh.calls.filter((x) => x.path.startsWith('/pulls') && x.method === 'POST')[0].body?.base).toBe('main');
  });

  it('a second commit is refused (one commit per approval)', async () => {
    const w = world();
    const { id } = await w.toPrOpen();
    const puts = w.gh.calls.filter((x) => x.method === 'PUT').length;
    expect((await w.commit(id)).status).toBe(409);
    expect(w.gh.calls.filter((x) => x.method === 'PUT')).toHaveLength(puts);
  });

  it('refuses to commit when the stored row no longer matches its hash', async () => {
    const w = world();
    const c = await w.create();
    const id = c.json.id as string;
    await w.decide(id, 'approve', c.json.contentHash as string);
    const stored = w.row(id).proposal as { results: { text: string }[] };
    stored.results[0].text += 'tampered';
    const r = await w.commit(id);
    expect([r.status, r.json.code, w.row(id).status]).toEqual([409, 'content_mismatch', 'FAILED']);
    expect(w.gh.calls.filter((x) => x.method !== 'GET')).toHaveLength(0);
  });
});

describe('status and merge', () => {
  it('status reports checks for the recorded head SHA only', async () => {
    const w = world();
    const { id, head } = await w.toPrOpen();
    w.gh.setChecks('f'.repeat(40), [w.gh.run('build', 'failure')]); // another commit: must not matter
    w.gh.setChecks(head, [w.gh.run('build', 'success'), w.gh.run('path-policy', null)]);
    let s = await w.status(id);
    expect(s.json).toMatchObject({ status: 'PR_OPEN', headSha: head, mergeable: false, checks: [{ name: 'build', conclusion: 'success' }, { name: 'path-policy', conclusion: null }] });
    w.gh.greenFor(head);
    s = await w.status(id);
    expect(s.json.mergeable).toBe(true);
    expect(w.gh.calls.filter((x) => x.path.includes('check-runs')).every((x) => x.path.includes(head))).toBe(true);
  });

  it('merge with green checks sends sha = head_sha, squash, and records the merge SHA', async () => {
    const w = world();
    const { id, pr, head } = await w.toPrOpen();
    w.gh.greenFor(head);
    const r = await w.merge(id);
    expect([r.status, r.json.status]).toEqual([200, 'MERGED']);
    const put = w.gh.calls.find((x) => x.method === 'PUT' && x.path === `/pulls/${pr}/merge`);
    expect(put?.body).toMatchObject({ sha: head, merge_method: 'squash' });
    expect(w.row(id)).toMatchObject({ status: 'MERGED', merge_sha: r.json.mergeSha });
    expect(w.db.tables.audit_events.map((e) => e.action)).toContain('proposal.merged');
  });

  it.each([
    ['a required check is missing', (w: ReturnType<typeof world>, h: string) => w.gh.setChecks(h, [w.gh.run('build', 'success')])],
    ['a required check is still running', (w: ReturnType<typeof world>, h: string) => w.gh.setChecks(h, [w.gh.run('build', 'success'), w.gh.run('path-policy', null)])],
    ['a required check failed', (w: ReturnType<typeof world>, h: string) => w.gh.setChecks(h, [w.gh.run('build', 'failure'), w.gh.run('path-policy', 'success')])],
    ['another check failed', (w: ReturnType<typeof world>, h: string) => w.gh.setChecks(h, [w.gh.run('build', 'success'), w.gh.run('path-policy', 'success'), w.gh.run('deploy-preview', 'failure')])],
    ['a green check comes from another app', (w: ReturnType<typeof world>, h: string) => w.gh.setChecks(h, [w.gh.run('build', 'success'), w.gh.run('path-policy', 'success', { app: { slug: 'other' } })])],
  ])('merge is refused when %s', async (_n, setup) => {
    const w = world();
    const { id, head } = await w.toPrOpen();
    setup(w, head);
    const r = await w.merge(id);
    expect([r.status, r.json.code, w.row(id).status]).toEqual([409, 'checks_not_green', 'PR_OPEN']);
    expect(w.gh.calls.some((x) => x.path.endsWith('/merge'))).toBe(false);
  });

  it('merge is refused and the row FAILED when the PR head changed after commit', async () => {
    const w = world();
    const { id, head } = await w.toPrOpen();
    w.gh.greenFor(head);
    const moved = w.gh.moveHead(`agent/app-${id}`);
    w.gh.greenFor(moved); // even with green checks on the new commit
    const r = await w.merge(id);
    expect([r.status, r.json.code, w.row(id).status]).toEqual([409, 'head_moved', 'FAILED']);
    expect(w.gh.calls.some((x) => x.path.endsWith('/merge'))).toBe(false);
  });

  it.each([
    ['a Class C file', { filename: '.github/workflows/ci.yml', status: 'modified' }],
    ['a Class C script', { filename: 'web/netlify/functions/me.mjs', status: 'modified' }],
    ['an extra Class A file', { filename: 'web/src/content/other.json', status: 'modified' }],
    ['an added file', { filename: 'docs/new-note.md', status: 'added' }],
  ])('merge is refused when the PR contains %s', async (_n, extra) => {
    const w = world();
    const { id, head } = await w.toPrOpen();
    w.gh.greenFor(head);
    w.gh.state.extraFiles.push(extra);
    const r = await w.merge(id);
    expect([r.status, r.json.code, w.row(id).status]).toEqual([409, 'class_not_allowed', 'PR_OPEN']);
    expect(w.gh.calls.some((x) => x.path.endsWith('/merge'))).toBe(false);
  });

  it('merge is refused when the PR is not this proposal\'s open PR', async () => {
    const w = world();
    const { id, head, pr } = await w.toPrOpen();
    w.gh.greenFor(head);
    w.gh.prs.get(pr)!.state = 'closed';
    expect((await w.merge(id)).json.code).toBe('pr_mismatch');
  });

  it('merge is refused as STALE when main moved after the commit', async () => {
    const w = world();
    const { id, head } = await w.toPrOpen();
    w.gh.greenFor(head);
    w.gh.advanceMain();
    const r = await w.merge(id);
    expect([r.status, r.json.code, r.json.status, w.row(id).status]).toEqual([409, 'stale', 'STALE', 'STALE']);
    expect(w.gh.calls.some((x) => x.path.endsWith('/merge'))).toBe(false);
  });

  it('merge needs a PR_OPEN row', async () => {
    const w = world();
    const c = await w.create();
    expect((await w.merge(c.json.id as string)).status).toBe(409);
  });

  it('a GitHub 405 on the merge marks the row STALE and merges nothing', async () => {
    const w = world();
    const { id, head } = await w.toPrOpen();
    w.gh.greenFor(head);
    w.gh.state.mergeStatus = 405;
    const r = await w.merge(id);
    expect([r.status, r.json.status, w.row(id).status]).toEqual([409, 'STALE', 'STALE']);
  });
});

describe('reject', () => {
  it('rejects a PENDING proposal without touching GitHub writes', async () => {
    const w = world();
    const c = await w.create();
    const r = await w.decide(c.json.id as string, 'reject', undefined);
    expect([r.status, w.row(c.json.id as string).status]).toEqual([200, 'REJECTED']);
    expect(w.gh.calls.filter((x) => x.method !== 'GET')).toHaveLength(0);
  });

  it('rejecting a PR_OPEN proposal closes the PR with exactly {"state":"closed"}', async () => {
    const w = world();
    const { id, pr } = await w.toPrOpen();
    expect((await w.decide(id, 'reject', undefined)).status).toBe(200);
    const patch = w.gh.calls.filter((x) => x.method === 'PATCH');
    expect(patch).toEqual([{ method: 'PATCH', path: `/pulls/${pr}`, body: { state: 'closed' } }]);
    expect(w.row(id).status).toBe('REJECTED');
  });
});

describe('GitHub wrapper', () => {
  it('only reaches allowlisted routes and never writes main', async () => {
    const gh = createGithub({ env: ENV, fetch: async () => new Response('{}') });
    await expect(gh.putFile({ path: 'web/x.json', branch: 'main', message: 'm', text: 't', blobSha: 'a' })).rejects.toThrow(/agent\/app-/);
    await expect(gh.createBranch('main', 'a'.repeat(40))).rejects.toThrow(/agent\/app-/);
    await expect(gh.getFile('web/x.json', 'main')).rejects.toThrow(/not allowed/); // refs must be a 40-hex SHA
  });

  it('returns null without a token or with a malformed repo', () => {
    expect(createGithub({ env: { ...ENV, GITHUB_TOKEN: '' } })).toBeNull();
    expect(createGithub({ env: { ...ENV, GITHUB_REPO: 'not a repo' } })).toBeNull();
  });

  it('evaluateChecks takes the latest run per name', () => {
    const r = (id: number, conclusion: string, name = 'build') => ({ id, name, status: 'completed', conclusion, app: { slug: 'github-actions' } });
    expect(evaluateChecks([r(1, 'failure'), r(2, 'success'), r(3, 'success', 'path-policy')]).green).toBe(true);
    expect(evaluateChecks([r(1, 'success'), r(2, 'failure'), r(3, 'success', 'path-policy')]).green).toBe(false);
  });
});
