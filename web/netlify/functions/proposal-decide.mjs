// POST /.netlify/functions/proposal-decide { id, decision: 'approve'|'reject', contentHash }  (aal2)
// approve: only PENDING, contentHash equal to the stored one, main head still equal to the stored base (else STALE).
// reject:  PENDING / APPROVED / PR_OPEN; closes the PR when one exists (ADR-0012 §9 PATCH constraints).
import { json, problem } from './_shared/auth.mjs';
import { conflict, failureResponse, guard, HASH64, notFound, readBody, staleResponse, UUID_V4 } from './_shared/pipeline.mjs';
import { branchFor } from './_shared/proposalStore.mjs';

async function approve(g, row, contentHash) {
  const actor = g.user.userId;
  if (row.status !== 'PENDING') return conflict();
  if (contentHash !== row.content_hash) {
    await g.store.audit({ actor, action: 'proposal.approved', outcome: 'approval_mismatch', proposalId: row.id });
    return problem(409, 'approval_mismatch', 'The approved content does not match the stored proposal.');
  }
  if ((await g.github.getMainHead()) !== row.base_sha) {
    if (await g.store.claim(row.id, 'PENDING', 'STALE')) await g.store.audit({ actor, action: 'proposal.stale', proposalId: row.id, detail: { baseSha: row.base_sha } });
    return staleResponse();
  }
  const at = new Date().toISOString();
  const won = await g.store.claim(row.id, 'PENDING', 'APPROVED', { approved_by: actor, approved_at: at }, { content_hash: contentHash, base_sha: row.base_sha });
  if (!won) return conflict();
  await g.store.audit({ actor, action: 'proposal.approved', proposalId: row.id, detail: { baseSha: row.base_sha, contentHash } });
  return json({ id: row.id, status: 'APPROVED', approvedAt: at });
}

async function reject(g, row) {
  const actor = g.user.userId;
  if (!['PENDING', 'APPROVED', 'PR_OPEN'].includes(row.status)) return conflict();
  if (row.pr_number) {
    // PR number comes from the row only. Close only an open PR of this repo whose head is this proposal's own branch.
    const pr = await g.github.getPr(row.pr_number);
    const same = pr?.head?.repo?.full_name?.toLowerCase() === g.github.repo.toLowerCase();
    if (pr?.state === 'open' && same && pr.head.ref === branchFor(row.id)) await g.github.closePr(row.pr_number);
    else if (pr?.state === 'open') return conflict('The pull request does not match this proposal. Close it on GitHub.');
  }
  if (!(await g.store.claim(row.id, row.status, 'REJECTED'))) return conflict();
  await g.store.audit({ actor, action: 'proposal.rejected', proposalId: row.id, detail: { prNumber: row.pr_number ?? null } });
  return json({ id: row.id, status: 'REJECTED' });
}

export async function handleDecide(req, deps = {}) {
  const g = await guard(req, deps, { method: 'POST', aal2: true });
  if (!g.ok) return g.response;
  const body = await readBody(req, { required: ['id', 'decision'], optional: ['contentHash'] });
  if (!body.ok) return body.response;
  const { id, decision, contentHash } = body.value;
  if (typeof id !== 'string' || !UUID_V4.test(id)) return problem(400, 'bad_request', 'id must be a UUID.');
  if (decision !== 'approve' && decision !== 'reject') return problem(400, 'bad_request', 'decision must be approve or reject.');
  if (contentHash !== undefined && (typeof contentHash !== 'string' || !HASH64.test(contentHash))) return problem(400, 'bad_request', 'contentHash must be 64 hex characters.');
  if (decision === 'approve' && contentHash === undefined) return problem(400, 'bad_request', 'contentHash is required to approve.');
  try {
    const row = await g.store.get(id);
    if (!row) return notFound();
    if (decision === 'reject' && contentHash !== undefined && contentHash !== row.content_hash) return problem(409, 'approval_mismatch', 'The content hash does not match the stored proposal.');
    return decision === 'approve' ? await approve(g, row, contentHash) : await reject(g, row);
  } catch (e) {
    return failureResponse(e);
  }
}

export default async (req) => handleDecide(req);
