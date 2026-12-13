// POST /.netlify/functions/proposal-commit { id }  (aal2) -> { id, status:'PR_OPEN', prNumber, headSha, branch }
// Only an APPROVED row. Re-validates at the stored base SHA, then writes the EXACT stored bytes to agent/app-<id>
// (serial contents writes), opens the PR and re-reads every file at the PR head SHA to prove the bytes (ADR-0012 §8).
import { json, problem } from './_shared/auth.mjs';
import { conflict, failureResponse, guard, notFound, readBody, staleResponse, UUID_V4 } from './_shared/pipeline.mjs';
import { sha256Hex } from './_shared/github.mjs';
import { branchFor } from './_shared/proposalStore.mjs';
import { contentHashInput, validateProposal } from '../../shared/agentPolicy.mjs';

class Abort extends Error {
  constructor(code) { super(code); this.code = code; }
}

/** Re-validates at baseSha and returns the stored results with their base blob SHAs; throws Abort on any difference. */
async function revalidate(g, row) {
  const { edits, summary, rationale, risk, results } = row.proposal;
  const files = new Map();
  for (const p of new Set(edits.map((e) => e.path))) files.set(p, await g.github.getFile(p, row.base_sha));
  const v = validateProposal(JSON.stringify({ summary, rationale, risk, edits }), (p) => files.get(p)?.text ?? null);
  if (!v.ok) throw new Abort(`revalidation_${v.code}`);
  const hash = sha256Hex(Buffer.from(contentHashInput({
    proposalId: row.id, baseSha: row.base_sha, edits, results: results.map((r) => ({ path: r.path, sha256: r.sha256 })),
  }), 'utf8'));
  if (hash !== row.content_hash || v.results.length !== results.length) throw new Abort('content_mismatch');
  return results.map((stored) => {
    const fresh = v.results.find((r) => r.path === stored.path);
    if (!fresh || fresh.text !== stored.text || sha256Hex(Buffer.from(stored.text, 'utf8')) !== stored.sha256) throw new Abort('content_mismatch');
    return { ...stored, blobSha: files.get(stored.path).blobSha };
  });
}

async function run(g, row) {
  const branch = branchFor(row.id);
  const files = await revalidate(g, row);
  if (!(await g.github.createBranch(branch, row.base_sha))) throw new Abort('branch_exists');
  const message = `agent(app): ${row.proposal.summary} [proposal ${row.id}, approved by ${row.approved_by}]`;
  for (const f of files) await g.github.putFile({ path: f.path, branch, message, text: f.text, blobSha: f.blobSha });
  const pr = await g.github.createPr({
    title: `agent(app): ${row.proposal.summary}`,
    head: branch,
    body: `Proposal ${row.id}\nContent hash ${row.content_hash}\nApproved by ${row.approved_by}\n\n${row.proposal.rationale}`,
  });
  if (!Number.isInteger(pr.number) || !pr.headSha) throw new Abort('pr_response');
  // Verify the written bytes at the PR head SHA before anything can be merged; a failed check closes the PR.
  try {
    const afterPr = await g.github.getPr(pr.number);
    if (afterPr?.head?.sha !== pr.headSha) throw new Abort('head_moved');
    for (const f of files) {
      const written = await g.github.getFile(f.path, pr.headSha);
      if (!written || written.sha256 !== f.sha256) throw new Abort('written_bytes_differ');
    }
  } catch (e) {
    await g.github.closePr(pr.number).catch(() => {});
    throw e;
  }
  return { number: pr.number, headSha: pr.headSha, branch };
}

export async function handleCommit(req, deps = {}) {
  const g = await guard(req, deps, { method: 'POST', aal2: true });
  if (!g.ok) return g.response;
  const body = await readBody(req, { required: ['id'] });
  if (!body.ok) return body.response;
  const { id } = body.value;
  if (typeof id !== 'string' || !UUID_V4.test(id)) return problem(400, 'bad_request', 'id must be a UUID.');
  const actor = g.user.userId;
  try {
    const row = await g.store.get(id);
    if (!row) return notFound();
    if (row.status !== 'APPROVED') return conflict();
    if ((await g.github.getMainHead()) !== row.base_sha) {
      if (await g.store.claim(id, 'APPROVED', 'STALE')) await g.store.audit({ actor, action: 'proposal.stale', proposalId: id, detail: { baseSha: row.base_sha } });
      return staleResponse();
    }
    if (!(await g.store.claim(id, 'APPROVED', 'COMMITTING', {}, { content_hash: row.content_hash, base_sha: row.base_sha }))) return conflict();
    await g.store.audit({ actor, action: 'proposal.commit_started', proposalId: id, detail: { baseSha: row.base_sha } });
    let out;
    try {
      out = await run(g, row);
    } catch (e) {
      const code = e instanceof Abort ? e.code : 'github_error';
      await g.store.claim(id, 'COMMITTING', 'FAILED');
      await g.store.audit({ actor, action: 'proposal.failed', outcome: code, proposalId: id });
      if (e instanceof Abort) return problem(409, code, 'The commit was stopped and nothing was merged. Create a new proposal.', { status: 'FAILED' });
      return failureResponse(e);
    }
    await g.store.claim(id, 'COMMITTING', 'PR_OPEN', { pr_number: out.number, head_sha: out.headSha });
    await g.store.audit({ actor, action: 'proposal.committed', proposalId: id, detail: { prNumber: out.number, headSha: out.headSha } });
    return json({ id, status: 'PR_OPEN', prNumber: out.number, headSha: out.headSha, branch: out.branch });
  } catch (e) {
    return failureResponse(e);
  }
}

export default async (req) => handleCommit(req);
