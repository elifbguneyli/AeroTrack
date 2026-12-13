// Test doubles for the agent pipeline: an in-memory Supabase (auth + the four tables) and an in-memory GitHub REST API.
// No network, synthetic ids only.
import { createHash } from 'node:crypto';

type Row = Record<string, unknown>;
export const ADMIN_ID = '00000000-0000-4000-8000-0000000000a1';
export const VIEWER_ID = '00000000-0000-4000-8000-0000000000b2';
export const ORIGIN = 'https://aerotrack-v2.netlify.app';
export const REPO = 'example-org/aerotrack-syn';
export const ENV = {
  SUPABASE_URL: 'https://project-ref.supabase.co', SUPABASE_SECRET_KEY: 'test-sk', ALLOWED_ORIGIN: ORIGIN,
  GITHUB_TOKEN: 'test-gh', GITHUB_REPO: REPO, AGENT_PIPELINE_ENABLED: 'true',
};

function makeToken(claims: Record<string, unknown>): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'none' })}.${enc(claims)}.sig`;
}
export const TOKENS = {
  aal1: makeToken({ sub: ADMIN_ID, aal: 'aal1' }),
  aal2: makeToken({ sub: ADMIN_ID, aal: 'aal2' }),
  viewer: makeToken({ sub: VIEWER_ID, aal: 'aal2' }),
};

/** In-memory Supabase client: only the calls auth.mjs and the pipeline make. */
export function fakeSupabase({ pipelineOn = true }: { pipelineOn?: boolean } = {}) {
  const tables: Record<string, Row[]> = {
    user_roles: [{ user_id: ADMIN_ID, role: 'super_admin' }, { user_id: VIEWER_ID, role: 'viewer' }],
    app_settings: [{ key: 'agent_pipeline_enabled', value: pipelineOn }],
    agent_proposals: [],
    audit_events: [],
  };
  const users: Record<string, { id: string; factors?: { status: string }[] }> = {
    [TOKENS.aal1]: { id: ADMIN_ID },
    [TOKENS.aal2]: { id: ADMIN_ID, factors: [{ status: 'verified' }] },
    [TOKENS.viewer]: { id: VIEWER_ID },
  };
  function builder(table: string) {
    const q: { op: string; payload?: Row; filters: [string, unknown][]; limit?: number; returning: boolean } = { op: 'select', filters: [], returning: false };
    const run = () => {
      const rows = tables[table] ?? [];
      const hit = rows.filter((r) => q.filters.every(([c, v]) => r[c] === v));
      if (q.op === 'insert') {
        rows.push({ created_at: new Date().toISOString(), ...q.payload });
        return { data: null, error: null };
      }
      if (q.op === 'update') {
        for (const r of hit) Object.assign(r, q.payload);
        return { data: q.returning ? hit.map((r) => ({ id: r.id })) : null, error: null };
      }
      return { data: hit.slice(0, q.limit ?? hit.length).map((r) => ({ ...r })), error: null };
    };
    const b = {
      select: () => { q.returning = true; return b; },
      insert: (p: Row) => { q.op = 'insert'; q.payload = p; return b; },
      update: (p: Row) => { q.op = 'update'; q.payload = p; return b; },
      eq: (c: string, v: unknown) => { q.filters.push([c, v]); return b; },
      order: () => b,
      limit: (n: number) => { q.limit = n; return b; },
      maybeSingle: async () => { const r = run(); return { data: (r.data as Row[] | null)?.[0] ?? null, error: null }; },
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
    };
    return b;
  }
  const client = {
    auth: { getUser: async (t: string) => (users[t] ? { data: { user: users[t] }, error: null } : { data: { user: null }, error: { message: 'invalid' } }) },
    from: builder,
  };
  return { tables, createClient: () => client };
}

const hex = (s: string, alg = 'sha256') => createHash(alg).update(s).digest('hex');
interface Pr { number: number; state: string; head: { ref: string; sha: string; repo: { full_name: string } }; base: { ref: string; repo: { full_name: string } } }
interface Run { id: number; name: string; status: string; conclusion: string | null; app: { slug: string } }

/** In-memory GitHub: commits are file maps, branches point at commits, PRs diff head against main. */
export function fakeGithub(initial: Record<string, string>) {
  let counter = 0;
  const newSha = () => hex(`commit-${++counter}`, 'sha1');
  const mainSha = newSha();
  const commits = new Map<string, Map<string, string>>([[mainSha, new Map(Object.entries(initial))]]);
  const refs = new Map<string, string>([['main', mainSha]]);
  const prs = new Map<number, Pr>();
  const checks = new Map<string, Run[]>();
  const calls: { method: string; path: string; body: Record<string, unknown> | undefined }[] = [];
  const state = { extraFiles: [] as { filename: string; status: string }[], mergeStatus: 200, baseOfPr: mainSha };

  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  const blob = (text: string) => hex(text).slice(0, 40);

  const fetchImpl = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    const prefix = `/repos/${REPO}`;
    const rest = decodeURIComponent(url.pathname.slice(prefix.length));
    calls.push({ method, path: rest + url.search, body });
    const auth = (init?.headers as Record<string, string>)?.authorization;
    if (!url.pathname.startsWith(prefix) || auth !== 'Bearer test-gh') return reply({}, 401);

    let m: RegExpExecArray | null;
    if (method === 'GET' && (m = /^\/git\/ref\/heads\/(.+)$/.exec(rest))) {
      const sha = refs.get(m[1]);
      return sha ? reply({ object: { sha } }) : reply({}, 404);
    }
    if (method === 'GET' && (m = /^\/contents\/(.+)$/.exec(rest))) {
      const text = commits.get(url.searchParams.get('ref') ?? '')?.get(m[1]);
      return text === undefined ? reply({}, 404) : reply({ type: 'file', encoding: 'base64', content: Buffer.from(text).toString('base64'), sha: blob(text) });
    }
    if (method === 'POST' && rest === '/git/refs') {
      const name = String(body?.ref).replace('refs/heads/', '');
      if (refs.has(name)) return reply({}, 422);
      refs.set(name, String(body?.sha));
      return reply({}, 201);
    }
    if (method === 'PUT' && (m = /^\/contents\/(.+)$/.exec(rest))) {
      const branch = String(body?.branch);
      const files = new Map(commits.get(refs.get(branch) ?? '') ?? []);
      if (!refs.has(branch) || blob(files.get(m[1]) ?? '') !== body?.sha) return reply({}, 409);
      files.set(m[1], Buffer.from(String(body?.content), 'base64').toString('utf8'));
      const sha = newSha();
      commits.set(sha, files);
      refs.set(branch, sha);
      return reply({ commit: { sha } });
    }
    if (method === 'POST' && rest === '/pulls') {
      const head = String(body?.head);
      const pr: Pr = { number: prs.size + 1, state: 'open', head: { ref: head, sha: refs.get(head) ?? '', repo: { full_name: REPO } }, base: { ref: 'main', repo: { full_name: REPO } } };
      prs.set(pr.number, pr);
      return reply(pr, 201);
    }
    if ((m = /^\/pulls\/(\d+)(\/files|\/merge)?$/.exec(rest))) {
      const pr = prs.get(Number(m[1]));
      if (!pr) return reply({}, 404);
      if (method === 'PATCH') { pr.state = String(body?.state); return reply(pr); }
      if (method === 'GET' && !m[2]) {
        return reply({ ...pr, head: { ...pr.head, sha: refs.get(pr.head.ref) ?? pr.head.sha }, changed_files: filesOf(pr).length });
      }
      if (method === 'GET') return reply(filesOf(pr));
      if (method === 'PUT') {
        if (state.mergeStatus !== 200) return reply({}, state.mergeStatus);
        if (body?.sha !== refs.get(pr.head.ref)) return reply({}, 409);
        const sha = newSha();
        commits.set(sha, commits.get(pr.head.sha) ?? new Map());
        refs.set('main', sha);
        pr.state = 'closed';
        return reply({ merged: true, sha });
      }
    }
    if (method === 'GET' && (m = /^\/commits\/([0-9a-f]{40})\/check-runs$/.exec(rest))) return reply({ check_runs: checks.get(m[1]) ?? [] });
    return reply({}, 404);
  };

  function filesOf(pr: Pr) {
    const base = commits.get(state.baseOfPr) ?? new Map<string, string>();
    const head = commits.get(refs.get(pr.head.ref) ?? '') ?? new Map<string, string>();
    const changed = [...head.keys()].filter((p) => head.get(p) !== base.get(p)).map((filename) => ({ filename, status: 'modified' }));
    return [...changed, ...state.extraFiles];
  }
  const run = (name: string, conclusion: string | null, extra: Partial<Run> = {}): Run =>
    ({ id: ++counter, name, status: conclusion ? 'completed' : 'in_progress', conclusion, app: { slug: 'github-actions' }, ...extra });

  return {
    fetch: fetchImpl, mainSha, calls, state, refs, commits, prs,
    advanceMain() { const sha = newSha(); commits.set(sha, new Map(commits.get(refs.get('main') ?? ''))); refs.set('main', sha); return sha; },
    setChecks(sha: string, runs: Run[]) { checks.set(sha, runs); },
    greenFor(sha: string) { checks.set(sha, [run('build', 'success'), run('path-policy', 'success')]); },
    run,
    moveHead(branch: string) { const sha = newSha(); commits.set(sha, new Map(commits.get(refs.get(branch) ?? ''))); refs.set(branch, sha); return sha; },
  };
}
