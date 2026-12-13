// Minimal GitHub REST wrapper for the agent change pipeline (ADR-0012 §8, §9). No octokit, no dependencies.
// Token and repo come from the Functions-scope environment (GITHUB_TOKEN, GITHUB_REPO = "owner/name"); the token is
// only ever sent as the Authorization header and never logged or returned. Errors carry the HTTP status only, never a
// response body. Only the routes the pipeline needs are reachable (allowlist below); `main` is never written.
import { createHash } from 'node:crypto';

export const REQUIRED_CHECKS = ['build', 'path-policy']; // ci.yml job `build`; path-policy.yml job `path-policy`
const API = 'https://api.github.com';
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SHA_RE = /^[0-9a-f]{40}$/;

export class GithubError extends Error {
  constructor(status, what) {
    super(`GitHub ${what} failed (HTTP ${status})`);
    this.name = 'GithubError';
    this.status = status;
  }
}

// ADR-0012 §9 wrapper allowlist. PATCH is `state: closed` only (reject closes the PR; never retargets it).
const ALLOWED = {
  GET: [/^\/git\/ref\/heads\/[^?]+$/, /^\/contents\/[^?]+\?ref=[0-9a-f]{40}$/, /^\/pulls\/\d+$/, /^\/pulls\/\d+\/files\?per_page=100&page=\d+$/,
    /^\/commits\/[0-9a-f]{40}\/check-runs\?per_page=100$/],
  POST: [/^\/git\/refs$/, /^\/pulls$/],
  PUT: [/^\/contents\/[^?]+$/, /^\/pulls\/\d+\/merge$/],
  PATCH: [/^\/pulls\/\d+$/],
};
const APP_BRANCH = /^agent\/app-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const appBranch = (b) => { if (!APP_BRANCH.test(b)) throw new Error('GitHub writes are limited to agent/app-<uuid> branches'); };
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');

export const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Returns a client, or null when GITHUB_TOKEN / GITHUB_REPO are missing or malformed (caller answers 503). */
export function createGithub({ env = process.env, fetch: fetchImpl = globalThis.fetch } = {}) {
  const token = typeof env?.GITHUB_TOKEN === 'string' ? env.GITHUB_TOKEN.trim() : '';
  const repo = typeof env?.GITHUB_REPO === 'string' ? env.GITHUB_REPO.trim() : '';
  if (!token || !REPO_RE.test(repo)) return null;

  async function call(method, path, body, okStatuses = []) {
    if (!(ALLOWED[method] ?? []).some((re) => re.test(path))) throw new Error(`GitHub route not allowed: ${method}`);
    if (method === 'PATCH' && JSON.stringify(body) !== '{"state":"closed"}') throw new Error('GitHub PATCH may only close a PR');
    const res = await fetchImpl(`${API}/repos/${repo}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'aerotrack-agent-pipeline',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok && !okStatuses.includes(res.status)) throw new GithubError(res.status, `${method} ${path.split('?')[0].split('/')[1]}`);
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return { status: res.status, data };
  }

  return {
    repo,
    /** Current head SHA of main. */
    async getMainHead() {
      const { data } = await call('GET', '/git/ref/heads/main');
      const sha = data?.object?.sha;
      if (typeof sha !== 'string' || !SHA_RE.test(sha)) throw new GithubError(502, 'main head');
      return sha;
    },
    /** File at `ref` (a 40-hex SHA): { text, blobSha, sha256 } or null when missing or not a plain file. */
    async getFile(path, ref) {
      const { status, data } = await call('GET', `/contents/${encPath(path)}?ref=${ref}`, undefined, [404]);
      if (status === 404 || !data || Array.isArray(data) || data.type !== 'file' || data.encoding !== 'base64' || typeof data.content !== 'string') return null;
      const bytes = Buffer.from(data.content, 'base64');
      return { text: bytes.toString('utf8'), blobSha: data.sha, sha256: sha256Hex(bytes) };
    },
    /** Creates refs/heads/<branch> at `sha`. Returns false when the branch already exists (never overwritten). */
    async createBranch(branch, sha) {
      appBranch(branch);
      const { status } = await call('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha }, [422]);
      return status !== 422;
    },
    /** Writes one file on `branch` (contents API; must be called serially). `blobSha` makes GitHub refuse a changed file. */
    async putFile({ path, branch, message, text, blobSha }) {
      appBranch(branch);
      const { data } = await call('PUT', `/contents/${encPath(path)}`, { message, content: Buffer.from(text, 'utf8').toString('base64'), branch, sha: blobSha });
      return data?.commit?.sha ?? null;
    },
    async createPr({ title, head, body }) {
      appBranch(head);
      const { data } = await call('POST', '/pulls', { title, head, base: 'main', body });
      return { number: data?.number, headSha: data?.head?.sha };
    },
    async getPr(number) {
      const { data } = await call('GET', `/pulls/${number}`);
      return data;
    },
    /** Every file of the PR (per_page=100 until a short page; stops with `truncated` at the 3000 listing cap). */
    async listPrFiles(number) {
      const files = [];
      for (let page = 1; page <= 30; page++) {
        const { data } = await call('GET', `/pulls/${number}/files?per_page=100&page=${page}`);
        if (!Array.isArray(data)) throw new GithubError(502, 'pr files');
        files.push(...data);
        if (data.length < 100) return { files, truncated: false };
      }
      return { files, truncated: true };
    },
    async listCheckRuns(sha) {
      const { data } = await call('GET', `/commits/${sha}/check-runs?per_page=100`);
      return Array.isArray(data?.check_runs) ? data.check_runs : [];
    },
    /** SHA-pinned squash merge: GitHub refuses (409) when the PR head is not `sha`. */
    async mergePr(number, { sha, title, message }) {
      const { data } = await call('PUT', `/pulls/${number}/merge`, { merge_method: 'squash', sha, commit_title: title, commit_message: message });
      return { merged: data?.merged === true, sha: data?.sha };
    },
    /** Closes a PR (body is exactly {"state":"closed"}). */
    async closePr(number) {
      await call('PATCH', `/pulls/${number}`, { state: 'closed' });
    },
  };
}

/**
 * ADR-0012 §9.4 on the check runs of ONE commit: each required name has a latest run by github-actions that completed
 * with success, and no other run concluded failure. Returns { green, checks:[{name, conclusion}] }.
 */
export function evaluateChecks(runs, required = REQUIRED_CHECKS) {
  const latest = new Map();
  for (const r of runs) {
    if (typeof r?.name !== 'string') continue;
    const prev = latest.get(r.name);
    if (!prev || (r.id ?? 0) > (prev.id ?? 0)) latest.set(r.name, r);
  }
  const checks = [...latest.values()].map((r) => ({ name: r.name, conclusion: r.status === 'completed' ? (r.conclusion ?? null) : null }));
  const ok = (name) => {
    const r = latest.get(name);
    return Boolean(r) && r.status === 'completed' && r.conclusion === 'success' && r.app?.slug === 'github-actions';
  };
  const failing = [...latest.values()].some((r) => !required.includes(r.name) && r.conclusion === 'failure');
  return { green: required.every(ok) && !failing, checks };
}
