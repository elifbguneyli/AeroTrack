/**
 * Client for the agent-change Netlify Functions (WP-4 contract, ADR-0012). The browser holds only the user's
 * Supabase access token; every function re-checks super_admin (and aal2 for decide/commit/merge) on the server.
 * Responses are validated strictly; anything unexpected is an error, never guessed.
 */
import type { RiskClass } from '../../shared/agentPolicy.mjs';

const FN = '/.netlify/functions';
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CLASSES: readonly string[] = ['A', 'A+', 'B', 'C'];

/** Server statuses (Diego's functions). Anything else is a bad response. */
export const STATUSES = ['PENDING', 'APPROVED', 'COMMITTING', 'PR_OPEN', 'MERGING', 'MERGED', 'REJECTED', 'STALE', 'FAILED'] as const;
export type PipelineStatus = (typeof STATUSES)[number];

export interface BaseFile { baseSha: string; path: string; text: string }
export interface ServerResult { path: string; cls: RiskClass; baseText: string; text: string }
export interface SubmitResult { id: string; contentHash: string; results: ServerResult[] }
export interface PrInfo { prNumber: number; headSha: string; prUrl: string | null }
export interface CheckRun { name: string; conclusion: string | null }
/** Merge is decided by the server (`mergeable`: required checks green on the stored head); the client does not list checks. */
export interface ProposalStatus {
  status: PipelineStatus; prNumber: number | null; headSha: string | null; mergeSha: string | null;
  checks: CheckRun[]; mergeable: boolean; headMoved: boolean;
}

export class AgentApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    detail: string,
    /** Policy failures (422) name the path and edit; STALE/FAILED carry the new row status. */
    readonly extra: { path?: string; editIndex?: number; rowStatus?: string } = {},
  ) {
    super(detail);
    this.name = 'AgentApiError';
  }
}

export type TokenSource = () => Promise<string | null>;

/**
 * Step-up transport (owner decision 9: approve, reject, commit and merge need aal2). Same shape as
 * `useStepUp().callWithStepUp` in web/src/auth: it gets a fresh token, runs `send(token)`, and on `403 aal2_required`
 * prompts for the TOTP code, verifies it and retries once (a cancel returns the 403). Non-privileged calls only add the token.
 */
export type AuthorizedSend = (accessToken: string) => Promise<Response>;
export type StepUp = (send: AuthorizedSend) => Promise<Response>;

export function isAal2Required(err: unknown): boolean {
  return err instanceof AgentApiError && err.status === 403 && err.code === 'aal2_required';
}

export interface AgentApi {
  getBase(path: string): Promise<BaseFile>;
  submit(proposalText: string, baseSha: string): Promise<SubmitResult>;
  decide(id: string, decision: 'approve' | 'reject', contentHash: string): Promise<{ status: string | null }>;
  commit(id: string): Promise<PrInfo>;
  status(id: string): Promise<ProposalStatus>;
  merge(id: string): Promise<{ mergeSha: string }>;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const bad = (what: string) => new AgentApiError(0, 'bad_response', `Unexpected response from the server (${what}).`);
const str = (o: Obj, k: string, re?: RegExp): string => {
  const v = o[k];
  if (typeof v !== 'string' || (re && !re.test(v))) throw bad(k);
  return v;
};
const optStr = (o: Obj, k: string, re?: RegExp): string | null => (o[k] === undefined || o[k] === null ? null : str(o, k, re));
const optNum = (o: Obj, k: string): number | null => {
  const v = o[k];
  if (v === undefined || v === null) return null;
  if (!Number.isInteger(v) || (v as number) < 1) throw bad(k);
  return v as number;
};

/** Only a GitHub pull-request URL is ever rendered as a link. */
export function safePrUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  return /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/\d+$/.test(raw) ? raw : null;
}

export function createAgentApi(getToken: TokenSource, stepUp?: StepUp): AgentApi {
  const plain: StepUp = async (send) => {
    const token = await getToken();
    if (!token) throw new AgentApiError(401, 'auth_required', 'Sign in to continue.');
    return send(token);
  };

  async function call(method: 'GET' | 'POST', fn: string, query: Record<string, string> | null, body?: Obj, privileged = false): Promise<Obj> {
    const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
    const send: AuthorizedSend = (token) => fetch(`${FN}/${fn}${qs}`, {
      method,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-AeroTrack-Client-Commit': __APP_COMMIT__,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    let res: Response;
    try {
      res = await (privileged && stepUp ? stepUp : plain)(send);
    } catch (e) {
      if (e instanceof AgentApiError) throw e;
      throw new AgentApiError(0, 'network', 'The server could not be reached.');
    }
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    if (!res.ok) {
      const p = isObj(json) ? json : {};
      const code = typeof p.code === 'string' ? p.code : `http_${res.status}`;
      const detail = typeof p.detail === 'string' ? p.detail : `Request failed (HTTP ${res.status}).`;
      throw new AgentApiError(res.status, code, detail, {
        ...(typeof p.path === 'string' ? { path: p.path } : {}),
        ...(Number.isInteger(p.editIndex) ? { editIndex: p.editIndex as number } : {}),
        ...(typeof p.status === 'string' ? { rowStatus: p.status } : {}),
      });
    }
    if (!isObj(json)) throw bad('body');
    return json;
  }

  return {
    async getBase(path) {
      const o = await call('GET', 'agent-base', { path });
      const out = { baseSha: str(o, 'baseSha', HEX40), path: str(o, 'path'), text: str(o, 'text') };
      if (out.path !== path) throw bad('path');
      return out;
    },
    async submit(proposalText, baseSha) {
      const o = await call('POST', 'proposals', null, { proposalText, baseSha });
      if (!Array.isArray(o.results) || o.results.length < 1) throw bad('results');
      const results = o.results.map((r): ServerResult => {
        if (!isObj(r)) throw bad('results');
        const cls = str(r, 'cls');
        if (!CLASSES.includes(cls)) throw bad('cls');
        return { path: str(r, 'path'), cls: cls as RiskClass, baseText: str(r, 'baseText'), text: str(r, 'text') };
      });
      return { id: str(o, 'id', UUID), contentHash: str(o, 'contentHash', HEX64), results };
    },
    async decide(id, decision, contentHash) {
      const o = await call('POST', 'proposal-decide', null, { id, decision, contentHash }, true);
      return { status: optStr(o, 'status') };
    },
    async commit(id) {
      const o = await call('POST', 'proposal-commit', null, { id }, true);
      const prNumber = optNum(o, 'prNumber');
      if (prNumber === null) throw bad('prNumber');
      return { prNumber, headSha: str(o, 'headSha', HEX40), prUrl: safePrUrl(o.prUrl) };
    },
    async status(id) {
      const o = await call('GET', 'proposal-status', { id });
      if (!Array.isArray(o.checks)) throw bad('checks');
      const checks = o.checks.map((c): CheckRun => {
        if (!isObj(c)) throw bad('checks');
        return { name: str(c, 'name'), conclusion: optStr(c, 'conclusion') };
      });
      const status = str(o, 'status');
      if (!(STATUSES as readonly string[]).includes(status)) throw bad('status');
      return {
        status: status as PipelineStatus, prNumber: optNum(o, 'prNumber'), headSha: optStr(o, 'headSha', HEX40), mergeSha: optStr(o, 'mergeSha', HEX40),
        checks, mergeable: o.mergeable === true, headMoved: o.headMoved === true,
      };
    },
    async merge(id) {
      const o = await call('POST', 'proposal-merge', null, { id }, true);
      return { mergeSha: str(o, 'mergeSha', HEX40) };
    },
  };
}
