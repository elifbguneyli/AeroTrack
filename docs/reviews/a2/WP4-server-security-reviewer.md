# WP-4 server-side agent change pipeline: security review (Zara, 2026-12-13)

Scope: migration 0002, `path-policy.yml`, the six functions, `_shared/{github,proposalStore,pipeline}.mjs` and the tests (Diego, uncommitted). The scope is reduced to an educational MVP, so this review reports real defects only. Evidence: `npx vitest run netlify` gave 2 files and 76/76 tests passed. `bash scripts/secret-scan.sh` passed.

**Verdict: APPROVED WITH CHANGES.** There are 0 Critical and 0 High findings, 1 Medium and 1 Low. Change 1 must be made before the first app merge. Change 2 can be made in the same PR.

Verified with no defect found:
- **Authorization.** Every function goes through `guard`, which checks super_admin from `user_roles` and then the kill switch. aal2 is required for decide (approve and reject), commit and merge.
- **Allowlist.** The server re-validates each proposal. It runs `parseProposal`, which canonicalises paths and rejects Class B and C, then `validateProposal` on files read at `base_sha`. Commit validates again at `base_sha`.
- **Exact approval.** The approve claim is guarded on `content_hash` and `base_sha`. Commit recomputes the hash.
- **Exact commit.** Each `putFile` is pinned to the base `blobSha`, and the bytes are re-read at the PR head SHA. The PR is closed on any mismatch.
- **Merge preconditions.** Merge requires that the PR is open, is from the same repo, has the head ref `agent/app-<id>` and base `main`, and that its head equals `head_sha`. The PR file list must be exactly the approved paths, all with status modified and Class A/A+. `build` and `path-policy` must both have succeeded on `head_sha`, run by the github-actions app. The merge is a squash pinned with `sha: head_sha`.
- **Token.** The token is never returned to the client or logged. Errors carry the HTTP status only, and the GitHub routes are restricted by an allowlist.
- **path-policy.** The job checks out `base.sha`, uses `persist-credentials: false`, and runs a quoted heredoc that never executes PR code.
- **RLS.** Row-level security is on, there are no policies, anon and authenticated are revoked, and service_role has no delete.

## Required changes
1. **Medium. A merge can land on a `main` that has moved (`web/netlify/functions/proposal-merge.mjs:47-50`).** Approve and commit require main HEAD to equal `base_sha`, but merge does not. GitHub will squash-merge a non-conflicting PR onto a newer `main`. The resulting file can then differ from the approved bytes, because edits made to the same file after `base_sha` are combined with the approved edit. **Fix:** before the `PR_OPEN -> MERGING` claim, require `getMainHead() === row.base_sha`; otherwise claim `PR_OPEN -> STALE` and return `staleResponse()`. A looser alternative: require each approved path's blob at main HEAD to equal its blob at `base_sha`. Add one test for the case where main moved.
2. **Low. The audit writes never detect failure (`web/netlify/functions/_shared/proposalStore.mjs:66-72`).** supabase-js does not throw on a failed insert; it returns `{ error }`, so the `try/catch` never runs and a lost audit row leaves no trace. **Fix:** check `error` and call `console.error('audit_write_failed', action, outcome)`, logging codes only.

## Rulings on Diego's three flagged items
- **Audit writes are best-effort: ACCEPTED for the MVP, provided change 2 is made.** The row itself keeps the approval record (`approved_by`, `approved_at`, `head_sha`, `merge_sha`), and a failed audit write must not report an error for a GitHub action that completed.
- **A crashed COMMITTING row is not resumed: ACCEPTED.** It fails safe: merge requires `PR_OPEN`, and `createBranch` never overwrites a branch. The owner closes any orphan PR or branch on GitHub and creates a new proposal.
- **The bootstrap PR passes path-policy (`path-policy.yml:78-81`): ACCEPTED.** The window is only the PR that adds `agentPolicy.mjs`. App merges are re-checked by the server whatever this job reports, and the token has no Workflows permission. Optional hardening: fail when the head ref starts with `agent/` and the policy is missing. Residual risk, accepted: on `pull_request` events the workflow file comes from the PR, so a PR could edit `path-policy.yml`. For app PRs, the server's exact-file check and the token's lack of Workflows permission block this.
