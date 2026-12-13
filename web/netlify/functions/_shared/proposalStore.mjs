// Persistence for agent proposals (table agent_proposals, migration 0002) and append-only audit events.
// All access uses the Supabase secret-key client from requireRole; the table has no client grants.
// Every state change is ONE conditional update (… WHERE id = $id AND status = $from [AND col = value]), so double
// clicks and races produce at most one commit and one merge (ADR-0012 §7).

export const STATUSES = ['PENDING', 'APPROVED', 'COMMITTING', 'PR_OPEN', 'MERGING', 'MERGED', 'REJECTED', 'STALE', 'FAILED'];
const TABLE = 'agent_proposals';

export class StoreError extends Error {
  constructor(what) {
    super(`proposal store: ${what}`);
    this.name = 'StoreError';
  }
}

export const branchFor = (id) => `agent/app-${id}`;

/** Row -> API view. No secrets; file texts only when `full`. */
export function toView(row, { full = false } = {}) {
  const p = row.proposal ?? {};
  const results = Array.isArray(p.results) ? p.results : [];
  return {
    id: row.id,
    status: row.status,
    baseSha: row.base_sha,
    contentHash: row.content_hash,
    summary: p.summary ?? null,
    rationale: p.rationale ?? null,
    risk: p.risk ?? null,
    paths: results.map((r) => r.path),
    prNumber: row.pr_number ?? null,
    headSha: row.head_sha ?? null,
    mergeSha: row.merge_sha ?? null,
    createdAt: row.created_at,
    approvedAt: row.approved_at ?? null,
    ...(full ? { results: results.map((r) => ({ path: r.path, cls: r.cls, baseText: r.baseText, text: r.text })) } : {}),
  };
}

export function createStore(admin) {
  const now = () => new Date().toISOString();
  return {
    async insert(row) {
      const { error } = await admin.from(TABLE).insert(row);
      if (error) throw new StoreError('insert failed');
    },
    async get(id) {
      const { data, error } = await admin.from(TABLE).select('*').eq('id', id).maybeSingle();
      if (error) throw new StoreError('read failed');
      return data ?? null;
    },
    async list(limit = 20) {
      const { data, error } = await admin.from(TABLE).select('*').order('created_at', { ascending: false }).limit(limit);
      if (error) throw new StoreError('list failed');
      return data ?? [];
    },
    /** status `from` -> `to` plus `patch`; `where` adds equality guards. Returns true only when exactly one row changed. */
    async claim(id, from, to, patch = {}, where = {}) {
      let q = admin.from(TABLE).update({ ...patch, status: to, updated_at: now() }).eq('id', id).eq('status', from);
      for (const [col, value] of Object.entries(where)) q = q.eq(col, value);
      const { data, error } = await q.select('id');
      if (error) throw new StoreError('update failed');
      return Array.isArray(data) && data.length === 1;
    },
    /** Best-effort append to audit_events: ids, SHAs, hashes and codes only (no email, token, file content). */
    async audit({ actor, action, outcome = 'ok', proposalId = null, detail = {} }) {
      let failed = false;
      try {
        const { error } = await admin.from('audit_events').insert({ actor, action, outcome, proposal_id: proposalId, detail });
        failed = Boolean(error);
      } catch {
        failed = true;
      }
      // Codes only: never the error object, actor, detail or file content. A failure must not undo a completed GitHub action.
      if (failed) console.error('audit_write_failed', action, outcome);
    },
  };
}
