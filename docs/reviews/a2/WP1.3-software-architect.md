# Review WP1.3 (Sienna): ADR-0008 and owner setup guide — Software Architect

Reviewer: Viktor (Software Architect) · Wave: R1 · Date: 2026-12-13
Reviewed: [`docs/decisions/ADR-0008-auth-roles-mfa-and-previews.md`](../../decisions/ADR-0008-auth-roles-mfa-and-previews.md),
[`docs/devops/owner-setup-supabase-google.md`](../../devops/owner-setup-supabase-google.md).
Checked against: [ADR-0009](../../decisions/ADR-0009-netlify-functions-secrets-and-fail-closed.md) (D1–D7),
[ADR-0010](../../decisions/ADR-0010-pwa-caching-update-and-kill-switch.md), [ADR-0013](../../decisions/ADR-0013-local-data-safety-schema-evolution.md),
[overview](../../architecture/overview.md), plan `docs/plans/2026-12-13-a2-implementation.md` (WP1.3 brief, P-A, P-B).

## Verdict: ACCEPT WITH REQUIRED CHANGES

The ADR is architecturally consistent with ADR-0009 and the overview on everything that matters: function list,
fail-closed order (role check before `aal`), production-only `VITE_SUPABASE_*` and demo-mode previews (OD-14,
addendum item 3), exact redirect allowlist, `app_settings` kill switch with functions read-only, insert-only audit with
triggers as the authoritative layer, no custom access-token hook. The owner guide's §10 env table matches ADR-0009 D2
row for row. The changes below are contract precision and two owner-guide checks that would give a wrong result.

## Consistency checks

| Topic | ADR-0009 / overview | ADR-0008 / guide | Result |
|---|---|---|---|
| Function list | `me`, `proposals`, `proposal-commit`, `proposal-merge`, `agent-prs` (+ contingency `fx-proxy`) | Same five in the action/aal table | Consistent |
| Error codes | D4 list with placeholder "ADR-0008 step-up code" | `aal2_required` + hint `mfa: enroll\|verify` | Consistent; `mfa` is an RFC 9457 extension member (I add it to D4 and WP3.0). Sub-mismatch code not named (RC-4) |
| Env table | D2 (7 Netlify rows + Google secret in Supabase only) | Guide §10 identical; ADR-0008 refers to an "env table above" that does not exist in the ADR | Content consistent; dangling reference (RC-5) |
| `me` response | D1: user id, DB role, `aal` | `{userId, role, aal, mfaEnrolled}`, no email | Consistent (additive field; I align D1 and WP3.0) |
| Previews | D2/D3: no public config, functions 503 `not_configured` | (c): production-only config, rule "never sign in on a preview", Low residual for SD-12 | Consistent |
| Kill switch | D5: env AND `app_settings` row, read every call, missing/unreadable = off | (e): RLS on, no policies, service_role read-only, seeded `false` | Consistent; value comparison not pinned (RC-3) |
| Audit | D6: insert-only; row content incl. PR number, SHAs, class, traceId | (e): fixed columns + `detail jsonb ≤ 8 KB` | Consistent in principle; field mapping missing (RC-2) |
| Role read | D3 step 5: re-read with secret key | `user_roles` revokes writes from service_role, keeps select; guard trigger | Consistent and stronger |

## Decision on `agent_proposals`: migration `0002`, not `0001`

**Decision:** `agent_proposals` is created in `supabase/migrations/0002_agent_proposals.sql`, owned by WP5.2 (Diego,
columns from ADR-0012 / Arjun, schema review Tomasz, Sienna reviews RLS and grants). Migration `0001` creates only
`profiles`, `user_roles`, `audit_events`, `app_settings`.

| Option | For | Against |
|---|---|---|
| A) in `0001` | One SQL run at P-A | ADR-0012 is not yet written; P-A would run a table whose columns and state machine are unreviewed; migrations are forward-only, so any later column change is a new migration anyway |
| **B) in `0002` (chosen)** | `0001` matches its name and P-A scope (auth only); the table ships with the state machine and the conditional-update tests that use it (A2-S-05); the WP3.1 SQL tests stay small | One more owner SQL run, at P-B (where the pipeline is enabled anyway) |

Consequences: `audit_events.proposal_id` must carry **no foreign key** (no dependency of `0001` on `0002`, and
append-only history must never cascade); the `agent_proposals` RLS/self-read tests move to `supabase/tests/` for
`0002`; P-B gains "run `0002` and its tests" before inserting/updating the kill-switch row (plan change for Maya).

## Required changes

1. **ADR-0008 (e), row `public.agent_proposals`:** replace the conditional "WP3.1 creates the table only if …
   otherwise in WP5.2's migration `0002`" with the definitive decision above (created in `0002_agent_proposals.sql`
   by WP5.2; same RLS-on, no-client-policy, revoke rule). In **"Decisions for implementation → WP3.1" item 2**, move
   the case "viewer select `agent_proposals`" out of the `0001` tests (keep `rowsecurity = true` for every `public`
   table, which covers `0002` once it runs). In the **owner guide "When to do which steps"** table, add a row:
   "Migration `0002` (agent proposals) and its tests: pause P-B, before step 3 of P-B; instructions in
   `docs/devops/runbook.md`".
2. **ADR-0008 (e), row `public.audit_events`:** state explicitly that `proposal_id` has **no foreign key**, and map
   ADR-0009 D6 row content to storage: `actor`, `action`, `outcome`, `proposal_id`, `at` as columns; `pr_number`,
   `base_sha`, `head_sha`, `class`, `trace_id` as named keys in `detail` (no other free text, no email, token or
   prompt).
3. **ADR-0008 (e), row `public.app_settings`:** pin the comparison: the pipeline is enabled only when `value` is
   exactly the JSON boolean `true` (`value = 'true'::jsonb`); any other value (including the string `"true"`), a
   missing row or a read error means disabled (ADR-0009 D5). Add the same sentence next to the P-B enable step when
   the runbook is written.
4. **ADR-0008 (a), server step 2:** name the error: `claims.sub ≠ user.id` or a `verifiedAal` failure returns
   `401` problem+json with `code: "auth_required"` (ADR-0009 D4), never a new code.
5. **ADR-0008 "Decisions for implementation", Owen line:** "env table above" → "env table in ADR-0009 D2 (mirrored in
   the owner guide §10)". ADR-0008 itself has no env table.
6. **Owner guide §14, check 5** (`/.netlify/functions/me` typed in the address bar): the expected result is wrong.
   A typed navigation sends no `Origin` and `Sec-Fetch-Site: none`, so ADR-0009 D3 step 3 rejects it **before**
   authentication with `403` problem+json `code: "origin_rejected"`. Change the expected result to "a JSON error
   (`403 origin_rejected`), no user data". The 401 path is covered by the mocked authz matrix (WP3.2) and the live
   matrix (WP6.1).
7. **Owner guide §12 step 5** (self-escalation check): the statement promotes viewers while a `super_admin` already
   exists, so the unique index can raise `duplicate key` and mask a failed revoke/guard — a false pass. Use a write
   that the index cannot catch, e.g. `update public.user_roles set role = 'viewer' where role = 'super_admin';` inside
   the same `begin; set local role service_role; … rollback;`, and state that only `permission denied` or the
   guard-trigger message is a pass; `duplicate key` or no error is a release blocker.

## Optional suggestions

- (e) Add an index `audit_events (actor, at)` for the ADR-0009 D7 sliding-window rate-limit query.
- (a) Call `mfa` an "extension member" in the problem+json text so implementers do not add it to the base schema.
- Sessions: note that supabase-js also writes a PKCE code-verifier entry derived from `storageKey`; ADR-0010's kill
  switch and ADR-0013's export already ignore every key outside `aerotrack:db*`, so no change is needed — one line
  saying "all `aerotrack:auth*` keys" would make the guarantee explicit.
- Guide §15.3: `delete from auth.sessions` is a direct write to a Supabase-managed schema; prefer the dashboard action
  and keep SQL as the fallback (already tagged `[NEEDS VERIFICATION]`).

## Follow-ups owned by me (no change requested from Sienna)

- ADR-0009 D1 `me` row: add `mfaEnrolled`; D4: name `aal2_required` and the `mfa` extension; both in WP3.0
  `openapi.yaml`.
- ADR-0009 D6/D7: an authenticated **viewer** can generate audited `403`s; D7 counts write actions only. I will make
  the rate limit also count denied authenticated calls (A2-S-19 amplification), reviewed by Zara.

## Open questions

- Maya: plan §5 P-B step 3 becomes "**update** the seeded `app_settings` row", and P-B gains "run migration `0002`
  and its tests" (decision above).
- Arjun (WP1.4): ADR-0012 must fix `agent_proposals` columns and the state machine; WP5.2 writes `0002` from it.
