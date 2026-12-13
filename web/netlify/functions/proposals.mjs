// POST /.netlify/functions/proposals { proposalText, baseSha } -> 201 { id, contentHash, results:[{path, cls, baseText, text}] }
// GET  /.netlify/functions/proposals[?id=] -> rows (no secrets). aal1 is enough (nothing is written to GitHub).
// The server re-runs the shared policy on files read AT baseSha; the browser result is never trusted.
import { randomUUID } from 'node:crypto';
import { json, problem } from './_shared/auth.mjs';
import { failureResponse, guard, notFound, readBody, SHA40, UUID_V4 } from './_shared/pipeline.mjs';
import { sha256Hex } from './_shared/github.mjs';
import { toView } from './_shared/proposalStore.mjs';
import { contentHashInput, parseProposal, validateProposal } from '../../shared/agentPolicy.mjs';

async function create(req, g) {
  const body = await readBody(req, { required: ['proposalText', 'baseSha'], max: 40_000 });
  if (!body.ok) return body.response;
  const { proposalText, baseSha } = body.value;
  if (typeof proposalText !== 'string' || typeof baseSha !== 'string' || !SHA40.test(baseSha)) {
    return problem(400, 'bad_request', 'proposalText must be text and baseSha a 40-character lower-case hex SHA.');
  }
  const actor = g.user.userId;
  const rejectPolicy = async (v) => {
    await g.store.audit({ actor, action: 'proposal.validation_failed', outcome: v.code, detail: { path: v.path ?? null } });
    return problem(422, v.code, v.reason, { path: v.path ?? null, editIndex: v.editIndex ?? null });
  };

  const parsed = parseProposal(proposalText);
  if (!parsed.ok) return rejectPolicy(parsed);
  if ((await g.github.getMainHead()) !== baseSha) return problem(409, 'base_moved', 'main has moved. Read the file again and re-run validation.');

  const files = new Map();
  for (const p of new Set(parsed.proposal.edits.map((e) => e.path))) files.set(p, (await g.github.getFile(p, baseSha))?.text ?? null);
  const v = validateProposal(proposalText, (p) => files.get(p));
  if (!v.ok) return rejectPolicy(v);

  const id = randomUUID();
  const results = v.results.map((r) => ({ path: r.path, cls: r.cls, sha256: sha256Hex(Buffer.from(r.text, 'utf8')), baseText: r.baseText, text: r.text }));
  const contentHash = sha256Hex(Buffer.from(contentHashInput({
    proposalId: id, baseSha, edits: v.proposal.edits, results: results.map((r) => ({ path: r.path, sha256: r.sha256 })),
  }), 'utf8'));
  const { summary, rationale, risk, edits } = v.proposal;
  await g.store.insert({ id, status: 'PENDING', base_sha: baseSha, proposal: { summary, rationale, risk, edits, results }, content_hash: contentHash, created_by: actor });
  await g.store.audit({ actor, action: 'proposal.created', proposalId: id, detail: { baseSha, contentHash, classes: results.map((r) => r.cls) } });
  return json({ id, contentHash, results: results.map((r) => ({ path: r.path, cls: r.cls, baseText: r.baseText, text: r.text })) }, 201);
}

async function read(req, g) {
  const id = new URL(req.url).searchParams.get('id');
  if (id === null) return json({ proposals: (await g.store.list(20)).map((r) => toView(r)) });
  if (!UUID_V4.test(id)) return problem(400, 'bad_request', 'id must be a UUID.');
  const row = await g.store.get(id);
  return row ? json(toView(row, { full: true })) : notFound();
}

export async function handleProposals(req, deps = {}) {
  const post = req.method === 'POST';
  const g = await guard(req, deps, { method: post ? 'POST' : 'GET' });
  if (!g.ok) return g.response;
  try {
    return post ? await create(req, g) : await read(req, g);
  } catch (e) {
    return failureResponse(e);
  }
}

export default async (req) => handleProposals(req);
