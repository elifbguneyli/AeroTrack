// GET /.netlify/functions/proposal-status?id= -> { status, prNumber, headSha, checks:[{name, conclusion}], mergeable }
// Check runs are read for the RECORDED head SHA only. `mergeable` = PR open, head unchanged and every required check
// green; it is advisory for the UI, proposal-merge re-checks everything. aal1 is enough (read only).
import { json, problem } from './_shared/auth.mjs';
import { failureResponse, guard, notFound, UUID_V4 } from './_shared/pipeline.mjs';
import { evaluateChecks } from './_shared/github.mjs';

export async function handleStatus(req, deps = {}) {
  const g = await guard(req, deps, { method: 'GET' });
  if (!g.ok) return g.response;
  const id = new URL(req.url).searchParams.get('id');
  if (id === null || !UUID_V4.test(id)) return problem(400, 'bad_request', 'id must be a UUID.');
  try {
    const row = await g.store.get(id);
    if (!row) return notFound();
    let checks = [];
    let mergeable = false;
    let headMoved = false;
    if (row.head_sha && ['PR_OPEN', 'MERGING', 'MERGED'].includes(row.status)) {
      const evaluated = evaluateChecks(await g.github.listCheckRuns(row.head_sha));
      checks = evaluated.checks;
      if (row.status === 'PR_OPEN') {
        const pr = await g.github.getPr(row.pr_number);
        headMoved = pr?.head?.sha !== row.head_sha;
        mergeable = pr?.state === 'open' && !headMoved && evaluated.green;
      }
    }
    return json({ status: row.status, prNumber: row.pr_number ?? null, headSha: row.head_sha ?? null, mergeSha: row.merge_sha ?? null, checks, mergeable, headMoved });
  } catch (e) {
    return failureResponse(e);
  }
}

export default async (req) => handleStatus(req);
