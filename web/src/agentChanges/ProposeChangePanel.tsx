/**
 * Agent Console "Propose a change" (WP-4 client, ADR-0012). Eight steps:
 * 1 load file at main HEAD · 2 Gemma proposes (verified Gemma only), browser validates, failures shown never repaired ·
 * 3 server re-validates, line diff · 4 approve/reject with contentHash · 5 create PR · 6 checks on the PR head ·
 * 7 merge when required checks succeed · 8 /version.json confirms the merge commit is live.
 * UI gating is a hint only: every function re-checks super_admin (and aal2) on the server (D-10).
 */
import { useEffect, useMemo, useState } from 'react';
import { canonicalisePath, classifyPath, validateProposal, type Proposal } from '../../shared/agentPolicy.mjs';
import { proposalEngineBlocker, requireProposalEngine } from '../ai/integrity';
import { useLocalAi } from '../ai/localAiContext';
import { hasRole, useAuth } from '../auth/authContext';
import { useStepUp } from '../auth/useStepUp';
import {
  AgentApiError, createAgentApi, isAal2Required,
  type BaseFile, type PrInfo, type ProposalStatus, type SubmitResult,
} from './api';
import { diffLines, diffStats, formatRow, withContext } from './diff';
import { buildProposalPrompt, buildReleaseNotePrompt, releaseNoteProposal, RELEASE_NOTES_PATH } from './proposalPrompt';
import { deployMessage, useDeployStatus } from './useDeployStatus';

export const DEFAULT_TARGET = 'web/src/content/how-it-works.json';
export const WHOLE_FILE_CONFIRMATION = 'I reviewed the whole file';
const STATUS_POLL_MS = 10_000;

type LocalCheck = { ok: true; proposal: Proposal; results: { path: string; baseText: string; text: string }[] } | { ok: false; code: string; reason: string };

interface Flow {
  base: BaseFile | null;
  raw: string | null;
  local: LocalCheck | null;
  submitted: SubmitResult | null;
  decision: 'approved' | 'rejected' | null;
  pr: PrInfo | null;
  status: ProposalStatus | null;
  mergeSha: string | null;
}
const EMPTY: Flow = { base: null, raw: null, local: null, submitted: null, decision: null, pr: null, status: null, mergeSha: null };

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

function errorText(e: unknown): string {
  if (isAal2Required(e)) return 'This step needs two-step verification (aal2). Enter your authenticator code when asked, then retry.';
  if (e instanceof AgentApiError) {
    if (e.code === 'pipeline_disabled') return 'Pipeline disabled by the owner.';
    if (e.code === 'stale' || e.code === 'base_moved') return `main has moved since this proposal; nothing was changed. Start again to read the file at the new commit. (${e.code})`;
    const where = [e.extra.path, e.extra.editIndex !== undefined ? `edit ${e.extra.editIndex + 1}` : null].filter(Boolean).join(', ');
    return `${e.message}${where ? ` [${where}]` : ''} (${e.code})`;
  }
  return e instanceof Error ? e.message : String(e);
}

export function DiffView({ path, baseText, text, wholeFile = false }: { path: string; baseText: string; text: string; wholeFile?: boolean }) {
  const lines = useMemo(() => diffLines(baseText, text), [baseText, text]);
  const rows = useMemo(() => withContext(lines, wholeFile ? Infinity : 3), [lines, wholeFile]);
  const { added, removed } = diffStats(lines);
  return (
    <figure className="diff-figure">
      <figcaption><code>{path}</code> <span className="muted">+{added} −{removed} lines</span></figcaption>
      <pre className="diff-view" aria-label={`Diff of ${path}`}>
        {rows.map((r, i) => (
          <span key={i} className={`diff-line diff-${r.kind}`}>{formatRow(r)}{'\n'}</span>
        ))}
      </pre>
    </figure>
  );
}

interface PanelProps {
  busy: boolean;
  setBusy: (b: boolean) => void;
}

export function ProposeChangePanel(props: PanelProps) {
  const auth = useAuth();
  let blocked: string | null = null;
  if (auth.status === 'demo') blocked = 'Sign-in is not configured (demo mode). Proposing application changes needs a signed-in super_admin.';
  else if (auth.status === 'loading' || auth.rolePending) blocked = 'Checking your sign-in…';
  else if (auth.status === 'signedOut') blocked = 'Sign in as the owner (super_admin) to propose application changes.';
  else if (!hasRole(auth.role, 'super_admin')) blocked = 'Only the owner (super_admin) can propose application changes. The server checks this as well.';
  return (
    <section className="card propose-change" aria-labelledby="propose-change-title">
      <h2 id="propose-change-title">Propose a change</h2>
      {blocked ? <p className="muted">{blocked}</p> : <ProposalFlow {...props} />}
    </section>
  );
}

function ProposalFlow({ busy, setBusy }: PanelProps) {
  const auth = useAuth();
  // Approve, reject, commit and merge go through the aal2 step-up (TOTP prompt, verify, retry once).
  const { callWithStepUp, stepUpDialog } = useStepUp();
  const ai = useLocalAi();
  const online = useOnline();
  const api = useMemo(
    () => createAgentApi(async () => {
      const fresh = auth.client ? (await auth.client.auth.getSession()).data.session : null;
      return (fresh ?? auth.session)?.access_token ?? null;
    }, callWithStepUp),
    [auth.client, auth.session, callWithStepUp],
  );
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const [request, setRequest] = useState('');
  const [flow, setFlow] = useState<Flow>(EMPTY);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const deploy = useDeployStatus(flow.mergeSha);

  const engineBlocker = proposalEngineBlocker(ai.status, ai.integrity);
  const disabled = !online || pending !== null || busy;
  const id = flow.submitted?.id ?? null;

  const run = async (label: string, fn: () => Promise<void>) => {
    setPending(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPending(null);
    }
  };

  const loadBase = () => run('load', async () => {
    const c = canonicalisePath(target.trim(), 'app');
    if (!c.ok) throw new Error(`Path rejected: ${c.reason}`);
    const cls = classifyPath(c.path);
    if (cls !== 'A' && cls !== 'A+') throw new Error(`Only content (Class A) and agent-read text (Class A+) can be changed here; ${c.path} is Class ${cls}.`);
    const base = await api.getBase(c.path);
    setFlow({ ...EMPTY, base });
  });

  const generate = () => run('generate', async () => {
    const base = flow.base;
    if (!base) return;
    requireProposalEngine(ai.status, ai.integrity); // throws for Qwen, unverified or mismatched Gemma
    const noteMode = base.path === RELEASE_NOTES_PATH;
    const messages = noteMode ? buildReleaseNotePrompt(request) : buildProposalPrompt({ request, path: base.path, baseSha: base.baseSha, baseText: base.text });
    setBusy(true);
    try {
      const out = await ai.generate(messages, { maxTokens: noteMode ? 256 : 1024, temperature: 0 });
      const raw = noteMode ? releaseNoteProposal(out, base.text) : out;
      const v = validateProposal(raw, (p) => (p === base.path ? base.text : null));
      const local: LocalCheck = v.ok ? { ok: true, proposal: v.proposal, results: v.results } : { ok: false, code: v.code, reason: v.reason };
      setFlow({ ...EMPTY, base, raw, local });
    } finally {
      setBusy(false);
    }
  });

  const submit = () => run('submit', async () => {
    if (!flow.base || !flow.raw || !flow.local?.ok) return;
    const submitted = await api.submit(flow.raw, flow.base.baseSha);
    setFlow((f) => ({ ...f, submitted }));
  });

  // The server result must equal the local result byte for byte; otherwise nothing can be approved.
  const mismatch = useMemo(() => {
    if (!flow.submitted || !flow.local?.ok) return false;
    const local = new Map(flow.local.results.map((r) => [r.path, r]));
    return flow.submitted.results.length !== local.size
      || flow.submitted.results.some((r) => local.get(r.path)?.text !== r.text || local.get(r.path)?.baseText !== r.baseText);
  }, [flow.submitted, flow.local]);
  const needsWholeFile = flow.submitted?.results.some((r) => r.cls === 'A+') ?? false;

  const decide = (decision: 'approve' | 'reject') => run(decision, async () => {
    if (!flow.submitted) return;
    await api.decide(flow.submitted.id, decision, flow.submitted.contentHash);
    setFlow((f) => ({ ...f, decision: decision === 'approve' ? 'approved' : 'rejected' }));
  });

  const createPr = () => run('commit', async () => {
    if (!id) return;
    const pr = await api.commit(id);
    setFlow((f) => ({ ...f, pr }));
  });

  const refreshStatus = () => run('status', async () => {
    if (!id) return;
    const status = await api.status(id);
    setFlow((f) => ({ ...f, status }));
  });

  const merge = () => run('merge', async () => {
    if (!id) return;
    const { mergeSha } = await api.merge(id);
    setFlow((f) => ({ ...f, mergeSha }));
  });

  // Step 6: poll the PR head checks until the server reports mergeable, a failure, or a terminal status.
  const st = flow.status;
  const sameHead = st !== null && st.headSha === flow.pr?.headSha && !st.headMoved;
  const canMerge = sameHead && st?.mergeable === true && st.status === 'PR_OPEN';
  const failedCheck = st?.checks.some((c) => c.conclusion !== null && !['success', 'neutral', 'skipped'].includes(c.conclusion)) ?? false;
  const terminal = st !== null && ['MERGED', 'REJECTED', 'STALE', 'FAILED'].includes(st.status);
  const stopPolling = canMerge || failedCheck || terminal || (st?.headMoved ?? false);
  useEffect(() => {
    if (!id || !flow.pr || flow.mergeSha || stopPolling || !online) return undefined;
    let stopped = false;
    const poll = async () => {
      try {
        const status = await api.status(id);
        if (!stopped) setFlow((f) => ({ ...f, status }));
      } catch (e) {
        if (!stopped) setError(errorText(e));
      }
    };
    void poll();
    const t = setInterval(() => void poll(), STATUS_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [api, id, flow.pr, flow.mergeSha, stopPolling, online]);

  const btn = (label: string, onClick: () => void, extra = false, primary = false) => (
    <button type="button" className={`btn${primary ? ' btn-primary' : ''}`} onClick={onClick} disabled={disabled || extra}>{label}</button>
  );

  return (
    <div className="propose-flow">
      <p className="muted">
        Local Gemma 4 proposes a small edit to a content file. Code computes the diff; you approve; GitHub checks run on a
        pull request; you merge; Netlify redeploys. Nothing is changed without your approval.
      </p>
      {!online && <p className="warning-text" role="status">You are offline. Actions are disabled until you are back online.</p>}
      {auth.aal !== 'aal2' && <p className="field-hint">Approve, reject, pull request and merge ask for your authenticator code first (aal2).</p>}
      {stepUpDialog}
      {error && <p className="danger-text" role="alert">{error}</p>}

      <ol className="propose-steps">
        <li>
          <h3>1. Choose the file</h3>
          <label className="field">
            <span className="field-label">File path (content files only)</span>
            <input className="input" value={target} onChange={(e) => setTarget(e.target.value)} disabled={flow.base !== null} />
          </label>
          {flow.base
            ? <p>Loaded <code>{flow.base.path}</code> at <code>{flow.base.baseSha.slice(0, 7)}</code>. {btn('Start again', () => { setFlow(EMPTY); setConfirmText(''); })}</p>
            : btn(pending === 'load' ? 'Loading…' : 'Load file from main', loadBase)}
        </li>

        {flow.base && (
          <li>
            <h3>2. Ask Gemma for a proposal</h3>
            {engineBlocker && <p className="warning-text" role="status">{engineBlocker} Proposing is disabled.</p>}
            <label className="field">
              <span className="field-label">Describe the change</span>
              <textarea className="input" rows={3} value={request} onChange={(e) => setRequest(e.target.value)} placeholder="For example: add a release note dated today that says the agent pipeline demo ran." />
            </label>
            {flow.base.path === RELEASE_NOTES_PATH && <p className="field-hint">Gemma writes the release note; the app builds the edit from the current file. Validation, review and approval are unchanged.</p>}
            {btn(pending === 'generate' ? 'Generating…' : flow.raw ? 'Generate again' : 'Generate proposal', generate, engineBlocker !== null || !request.trim() || flow.submitted !== null, true)}
            {flow.raw !== null && (
              <details>
                <summary>Proposal (raw text)</summary>
                <pre className="raw-output">{flow.raw}</pre>
              </details>
            )}
            {flow.local && !flow.local.ok && (
              <p className="danger-text" role="alert">
                The proposal failed validation and was not sent: {flow.local.reason} ({flow.local.code}). It is not repaired automatically; generate again or change the request.
              </p>
            )}
          </li>
        )}

        {flow.local?.ok && (
          <li>
            <h3>3. Review the diff</h3>
            <p><strong>{flow.local.proposal.summary}</strong> <span className="muted">· risk {flow.local.proposal.risk}</span></p>
            {flow.local.proposal.rationale && <p className="muted">{flow.local.proposal.rationale}</p>}
            {(flow.submitted?.results ?? flow.local.results).map((r) => (
              <DiffView key={r.path} path={r.path} baseText={r.baseText} text={r.text} wholeFile={needsWholeFile} />
            ))}
            {flow.submitted
              ? <p className="muted">Server validation passed. Proposal <code>{flow.submitted.id}</code>, content hash <code>{flow.submitted.contentHash.slice(0, 12)}</code>.</p>
              : btn(pending === 'submit' ? 'Sending…' : 'Send for server validation', submit)}
            {mismatch && <p className="danger-text" role="alert">The server result differs from the local validation. This proposal cannot be approved.</p>}
          </li>
        )}

        {flow.submitted && !mismatch && (
          <li>
            <h3>4. Approve or reject</h3>
            {flow.decision === null ? (
              <>
                {needsWholeFile && (
                  <label className="field">
                    <span className="field-label">Agent-read text: type “{WHOLE_FILE_CONFIRMATION}”</span>
                    <input className="input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
                  </label>
                )}
                <div className="btn-row">
                  {btn(pending === 'approve' ? 'Approving…' : 'Approve', () => void decide('approve'), needsWholeFile && confirmText !== WHOLE_FILE_CONFIRMATION, true)}
                  {btn(pending === 'reject' ? 'Rejecting…' : 'Reject', () => void decide('reject'))}
                </div>
              </>
            ) : <p role="status">{flow.decision === 'approved' ? 'Approved.' : 'Rejected. Nothing will be committed.'}</p>}
          </li>
        )}

        {flow.decision === 'approved' && (
          <li>
            <h3>5. Pull request</h3>
            {flow.pr ? (
              <p>
                {flow.pr.prUrl ? <a href={flow.pr.prUrl} target="_blank" rel="noopener noreferrer">Pull request #{flow.pr.prNumber}</a> : <>Pull request #{flow.pr.prNumber}</>}{' '}
                <span className="muted">head <code>{flow.pr.headSha.slice(0, 7)}</code></span>
              </p>
            ) : btn(pending === 'commit' ? 'Creating…' : 'Create pull request', createPr, false, true)}
          </li>
        )}

        {flow.pr && (
          <li>
            <h3>6. Checks</h3>
            {st && st.checks.length > 0 ? (
              <ul className="plain-list" aria-label="Checks on the pull request head">
                {st.checks.map((c, i) => <li key={`${c.name}-${i}`}><code>{c.name}</code>: {c.conclusion ?? 'in progress'}</li>)}
              </ul>
            ) : <p className="muted">Waiting for checks to start…</p>}
            {st && <p className="muted">Status: {st.status}{st.mergeable ? ' · required checks passed' : ''}</p>}
            {st?.headMoved && <p className="danger-text" role="alert">The pull request head changed after approval. It cannot be merged from here.</p>}
            {!flow.mergeSha && btn(pending === 'status' ? 'Refreshing…' : 'Refresh checks', refreshStatus)}
          </li>
        )}

        {flow.pr && (
          <li>
            <h3>7. Merge</h3>
            {flow.mergeSha
              ? <p role="status">Merged as <code>{flow.mergeSha.slice(0, 7)}</code>.</p>
              : (
                <>
                  {!canMerge && <p className="field-hint">Merge is available when the server reports that every required check passed on the pull request head.</p>}
                  {btn(pending === 'merge' ? 'Merging…' : 'Merge pull request', merge, !canMerge, true)}
                </>
              )}
          </li>
        )}

        {flow.mergeSha && (
          <li>
            <h3>8. Redeploy</h3>
            <p role="status" className={deploy.state === 'deployed' ? 'success-text' : undefined}>{deployMessage(deploy, flow.mergeSha)}</p>
          </li>
        )}
      </ol>
    </div>
  );
}
