# Review WP1.4 (Arjun): ADR-0012, ADR-0014, version.json contract, example 01 — Security Engineer

Reviewer: Zara (Security Engineer, release veto) · Wave: R1 · Date: 2026-12-13 · Single reviewer for this WP
Reviewed: [ADR-0012](../../decisions/ADR-0012-agent-change-pipeline.md),
[ADR-0014](../../decisions/ADR-0014-local-ai-runtime-integrity.md),
[version-json-contract.md](../../architecture/version-json-contract.md),
[example 01](../../../knowledge/agent-console-engineer/examples/01-validate-and-apply-proposal.example.mjs).
Checked against: [findings register](../../security/a2-findings-register.md) (A2-S-01..-08, -11),
[gate](../../security/a2-go-no-go-gate.md) items 2, 5, 8, 10, ADR-0008 (a), ADR-0009 D3–D5, ADR-0010.
Evidence: `node …/01-validate-and-apply-proposal.example.mjs` → PASS (18 traversal/encoding and 16 class cases
rejected; old-regex acceptance of the three traversal paths asserted).

> Educational prototype, synthetic data only. Design-level review; no secrets, no exploit payloads.

## Verdict: ACCEPT WITH REQUIRED CHANGES

The design closes A2-S-03, -05, -06 and the app side of A2-S-01/-04 at design level, and A2-S-08 without forced
re-download. None of the required changes below reverses a decision; they close gaps that WP5.2/WP1.8/WP1.9 would
otherwise build wrongly.

## Rulings on the points raised

| Topic | Ruling |
|---|---|
| Stricter classes: all agent-readable Markdown = A+ | **Accepted.** Correct reading of CLAUDE.md rule 5; supersedes my narrower A+ list (A2-S-04) |
| Extra Class C (`web/scripts/**`, pipeline/agents/PWA/integrations code, `main.tsx`, console page, `docs/{plans,reviews,assignment-2}/**`, records, `README.md`, `knowledge/*/examples/**`); case-insensitive C matching; deny by default | **Accepted.** Evidence and review records must not be agent-editable |
| `.d.mts` instead of `.d.ts` for the shared module | **Accepted.** Measured (TS7016 with `.d.ts`); both files are Class C under `web/shared/**` |
| `PATCH pulls` (close on reject) added to the GitHub wrapper | **Accepted with constraints** (required change 3) |
| Self-hosted LiteRT, all four variants, per-file SHA-256 lock, CI `--verify-dist` (A2-S-03) | **Accepted.** Chain npm integrity → committed lock → built output is sound. A2-S-03 stays Open until the W2 preview check passes; CDN fallback = RR-8 (High, owner acceptance or no-go) |
| Gemma verify-without-redownload, `unverified`/`mismatch` states, marker in the model cache (A2-S-08) | **Accepted.** Mismatch → not loaded is right. Qwen unhashed = Low residual (I add it to the register as RR-11) |
| Approval binding {id, contentHash, baseSha}; Claude Code binding {id, prNumber, headSha, filesHash}; SHA-pinned squash merge; never "update branch" (A2-S-05) | **Accepted** |
| `minClientCommit` / `409 client_outdated` on exact commit equality | **Accepted as a stale-client guard, not an authorization control** (required change 5) |
| Release flags in committed `web/release-flags.json` (orchestrator position) | **Accepted.** Reviewed, auditable, no redeploy-only env flag; must be Class C explicitly (required change 6) |

## Required changes

1. **ADR-0012 §1 cross-cutting rules — fail-closed wording.** Replace "fail closed (503) without secrets, off
   production" with ADR-0009 D3 wording: absent production-only configuration → `503 not_configured`; kill switch
   not the jsonb boolean `true` (missing row, string, read error) → `503 pipeline_disabled`. No runtime context check.
2. **One `aal` table.** ADR-0012 §1/§7 and the contract §5 require `aal2` for **reject**; ADR-0008 (a) accepts
   `aal1`. Ruling: **reject requires `aal2`**, because it now writes to GitHub (`PATCH pulls`). Keep ADR-0012 as is;
   Sienna updates the ADR-0008 (a) table and I update gate item 2. List stays `aal1`; "propose" = `proposals` create.
3. **`PATCH pulls` constraints (ADR-0012 §9 wrapper list).** The wrapper sends exactly `{"state":"closed"}` (no
   `title`, `body` or `base`: changing `base` would retarget a PR); the PR number comes only from the proposal row,
   never from the request; the PR must be open, same-repo, with `head.ref` starting `agent/`. Add these as WP5.2 tests.
4. **Claude Code PR import (ADR-0012 §6, `agent-prs`).** Import only PRs with `head.ref` matching
   `^agent/cc-[a-z0-9-]{3,48}$`, head repo = base repo, base `main`, state open. Any other PR (for example the A2
   working-branch PR) is not importable and is merged, if at all, by the owner on GitHub.
5. **Client-commit check (contract §5, ADR-0012 §1).**
   - State that `X-AeroTrack-Client-Commit` is client-supplied and only a stale-client guard (threat model TA-FN-07),
     never an authorization control.
   - Define how a function knows its own build commit: a constant generated at build from the same computed commit
     as `__APP_COMMIT__` (not a runtime `COMMIT_REF` read, which is `[NEEDS VERIFICATION]`). If the value is missing
     or `"local"` in production, privileged writes fail closed (`503 not_configured`).
   - Viktor aligns ADR-0010 ("refuse clients below `minClientCommit`") with the equality rule.
6. **`web/release-flags.json` explicitly in Class C** (ADR-0012 §3 table and §11 "brief checklist"); today it is only
   caught by "anything unmatched". Contract §2: drop "open question for Owen and Maya" and record the decision; the
   writer validates the file strictly (`security` boolean, `minClientCommit` null or 40 hex) and fails the build
   otherwise.
7. **`tokens.css` grammar (ADR-0012 §4.2b).** Colours with an alpha channel (`#rgba`, `#rrggbbaa`, `rgba()`, `hsla()`)
   are either rejected for text, background and banner tokens or included in the contrast computation over the
   underlying background; add the compliance-banner text/background pair to the contrast list. Otherwise a Class A
   edit can make the banner unreadable without failing any check.
8. **ADR-0014 §1 feasibility gate.** Add to the owner check: a DevTools Network capture showing zero requests to
   `cdn.jsdelivr.net` during Gemma initialisation, and the served `/litert/0.20.0/*` bytes match the lock (one file
   re-hashed or size-checked). Record the result as the A2-S-03 live evidence (gate items 9 and 10).

## Optional suggestions

- Consider Class C for the data-safety core (`web/src/data/{persistence,store,storage,backup}.ts`, OD-7) instead of B.
- Audit `proposal.merge_refused` reasons as stable codes so WP6.2 can count refusals per class.

## Effect on my files (I apply after acceptance; not edited in this review)

- Gate item 2: reject moves to `aal2`. Register: RR-11 (Qwen files unhashed, Low); A2-S-03/-05/-06/-08 remain Open
  until WP1.8, WP1.9, WP5.2 tests and the live checks.
