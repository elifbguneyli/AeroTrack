// POST /.netlify/functions/proposal-merge { id }  (aal2) -> { id, status:'MERGED', mergeSha }
// Everything is re-read from GitHub at merge time (ADR-0012 §9): PR open, same repo, own branch, head SHA equal to the
// recorded one, every PR file Class A / A+ and exactly the approved paths, required checks green for that head SHA.
// Then PUT merge with sha = head_sha (squash): GitHub itself refuses when the head moved.
import { json, problem } from './_shared/auth.mjs';
import { conflict, failureResponse, guard, notFound, readBody, staleResponse, UUID_V4 } from './_shared/pipeline.mjs';
import { evaluateChecks } from './_shared/github.mjs';
import { branchFor } from './_shared/proposalStore.mjs';
import { classifyPrFiles } from '../../shared/agentPolicy.mjs';

export async function handleMerge(req, deps = {}) {
  const g = await guard(req, deps, { method: 'POST', aal2: true });
  if (!g.ok) return g.response;
  const body = await readBody(req, { required: ['id'] });
  if (!body.ok) return body.response;
  const { id } = body.value;
  if (typeof id !== 'string' || !UUID_V4.test(id)) return problem(400, 'bad_request', 'id must be a UUID.');
  const actor = g.user.userId;
  const refuse = async (status, code, detail) => {
    await g.store.audit({ actor, action: 'proposal.merge_refused', outcome: code, proposalId: id });
    return problem(status, code, detail);
  };
  try {
    const row = await g.store.get(id);
    if (!row) return notFound();
    if (row.status !== 'PR_OPEN' || !row.pr_number || !row.head_sha) return conflict();

    const pr = await g.github.getPr(row.pr_number);
    const repo = g.github.repo.toLowerCase();
    const mine = pr?.state === 'open' && pr.base?.ref === 'main' && pr.head?.ref === branchFor(id)
      && pr.head?.repo?.full_name?.toLowerCase() === repo && pr.base?.repo?.full_name?.toLowerCase() === repo;
    if (!mine) return refuse(409, 'pr_mismatch', 'The pull request is not this proposal\'s open pull request.');
    if (pr.head.sha !== row.head_sha) {
      await g.store.claim(id, 'PR_OPEN', 'FAILED');
      await g.store.audit({ actor, action: 'proposal.failed', outcome: 'head_moved', proposalId: id, detail: { recorded: row.head_sha, seen: pr.head.sha } });
      return problem(409, 'head_moved', 'The pull request head changed after approval. Nothing was merged.', { status: 'FAILED' });
    }

    const { files, truncated } = await g.github.listPrFiles(row.pr_number);
    const cls = classifyPrFiles(files);
    const approved = row.proposal.results.map((r) => r.path).sort().join('\n');
    const exact = files.map((f) => f.filename).sort().join('\n') === approved && files.every((f) => f.status === 'modified');
    if (truncated || files.length !== pr.changed_files || !['A', 'A+'].includes(cls.cls) || !exact) {
      return refuse(409, 'class_not_allowed', 'The pull request contains files that the app may not merge. The owner must review it on GitHub.');
    }

    const evaluated = evaluateChecks(await g.github.listCheckRuns(row.head_sha));
    if (!evaluated.green) return refuse(409, 'checks_not_green', 'Required checks have not all succeeded for this commit.');

    if ((await g.github.getMainHead()) !== row.base_sha) {
      if (await g.store.claim(id, 'PR_OPEN', 'STALE')) await g.store.audit({ actor, action: 'proposal.stale', proposalId: id, detail: { baseSha: row.base_sha } });
      return staleResponse();
    }

    if (!(await g.store.claim(id, 'PR_OPEN', 'MERGING', {}, { head_sha: row.head_sha }))) return conflict();
    let merged;
    try {
      merged = await g.github.mergePr(row.pr_number, { sha: row.head_sha, title: `agent(app): ${row.proposal.summary} (#${row.pr_number})`, message: `Proposal ${id}\nApproved by ${row.approved_by}` });
    } catch (e) {
      const stale = e?.status === 405;
      await g.store.claim(id, 'MERGING', stale ? 'STALE' : 'FAILED');
      await g.store.audit({ actor, action: stale ? 'proposal.stale' : 'proposal.failed', outcome: `merge_http_${e?.status ?? 'error'}`, proposalId: id });
      return e?.status === 405 || e?.status === 409 ? problem(409, 'merge_refused', 'GitHub refused the merge. Nothing was merged.', { status: stale ? 'STALE' : 'FAILED' }) : failureResponse(e);
    }
    if (!merged.merged || !merged.sha) {
      await g.store.claim(id, 'MERGING', 'FAILED');
      await g.store.audit({ actor, action: 'proposal.failed', outcome: 'merge_not_confirmed', proposalId: id });
      return problem(409, 'merge_refused', 'GitHub did not confirm the merge.', { status: 'FAILED' });
    }
    await g.store.claim(id, 'MERGING', 'MERGED', { merge_sha: merged.sha });
    await g.store.audit({ actor, action: 'proposal.merged', proposalId: id, detail: { prNumber: row.pr_number, headSha: row.head_sha, mergeSha: merged.sha } });
    return json({ id, status: 'MERGED', mergeSha: merged.sha });
  } catch (e) {
    return failureResponse(e);
  }
}

export default async (req) => handleMerge(req);
