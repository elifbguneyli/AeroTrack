# ADR-0012: Agent change pipeline: risk classes, shared policy, approval binding and controlled merge

Status: **Proposed** (2026-12-13) · Deciders: Arjun (agent-console-engineer; the owner delegated the remaining
local-AI and pipeline technical decisions on 2026-12-13) · Reviewers (R1): Zara (security, veto), Viktor (architecture)
Owner decisions applied: OD-12, OD-14, OD-15 and the "Agent Console: live application changes" section of the owner
brief (2026-12-13) `[DECIDED]`; plan decisions P-4, P-6, P-7 (`docs/plans/2026-12-13-a2-implementation.md` §0).
Related: ADR-0006 (local AI deviation), ADR-0008 (auth, roles, MFA; Sienna), ADR-0009 (functions, secrets, fail-closed,
kill switch; Viktor), ADR-0010 (PWA caching; Viktor), ADR-0014 (local AI runtime integrity; Arjun),
`docs/architecture/version-json-contract.md`.

## Context
The owner wants a `super_admin` to request a small application change from the live Agent Console, review the exact
diff, approve, open a pull request, have CI run against that exact commit, merge, and see Netlify redeploy. This is the
Step 15 demonstration (plan §4). Larger changes come from Claude Code branches through the same review path.
Agents must not be able to change their own restrictions, auth rules, CI gates or privileged functions.

The forces come from the interviews (2026-12-12):
- **Zara §5–§6:** six High findings. Four of them concern this pipeline:
  - A2-S-01: a PR can weaken CI.
  - A2-S-04: agent-read Markdown becomes stored prompt injection.
  - A2-S-05: TOCTOU between approval and merge.
  - A2-S-06: the example allowlist accepted `docs/../CLAUDE.md`.
- **Viktor Q4/Q5 and decisions 3–6, 9, 10:** narrow allowlist, extended denylist, merge-time re-validation of the
  real PR file list, one shared policy module, `/version.json` deploy confirmation, STALE handling, one function per
  privileged action.
- **Model limits (a2-07 §2 `[VERIFIED]`):** Gemma 4 E2B LiveCodeBench v6 44.0 %, MRCR v2 128k 19.1 %. Small, local
  edits only.
- **GitHub facts:**
  - Contents writes must be serial `[VERIFIED a2-05 §1]`.
  - A token without Workflows permission cannot write `.github/workflows/**` `[VERIFIED a2-05 §2]`.
  - The "Protect Main" ruleset requires `build` with `strict: true` and has empty bypass actors `[VERIFIED by Zara, gh api GET, 2026-12-12]`.

Requirement mapping: R-numbers in `docs/assignment-2-gap-analysis.md` (Agent Console); D-4, D-5, D-7, D-10 in
`docs/assignment-2-roadmap.md` §0.

## Options considered
| Topic | Options | Chosen |
|---|---|---|
| What the app may change | (1) Viktor's narrow list only; (2) Zara's classes A / A+ / B / C; (3) broad app-mergeable code | **(2)**, made stricter (§3) |
| Who proposes code | (1) Gemma for everything; (2) Gemma A/A+ only, Claude Code for B; (3) no in-app proposals | **(2)** (P-4) |
| Approval binding | (1) proposal id only; (2) id + content hash + base SHA, merge pinned to the head SHA | **(2)** (A2-S-05) |
| Shared policy format | (1) plain ESM `.mjs` + `.d.mts`, zero imports; (2) TypeScript compiled per consumer; (3) three copies; (4) Node type stripping of `.ts` | **(1)** (§11) |
| Deploy confirmation | (1) Netlify API token; (2) GitHub deployment statuses; (3) same-origin `/version.json` | **(3)**, no new credential |
| Stale base | (1) always reject; (2) re-apply in place and re-approve; (3) mark STALE and offer "Refresh", which creates a new proposal at the new head | **(3)**: one approval binding per row, never mutated |

## Decision

### 1. The pipeline as implemented in A2
```mermaid
flowchart LR
  P[1 Propose<br/>Gemma A/A+ or Claude Code branch] --> V[2 Validate<br/>browser, then server at base SHA]
  V --> D[3 Diff<br/>server-computed, text only]
  D --> A[4 Approve<br/>super_admin + aal2, bound to hash + base SHA]
  A --> C[5 Commit<br/>agent/app-uuid, serial writes, PR, content re-read]
  C --> G[6 Gate<br/>GitHub Actions build + path-policy for the head SHA; Deploy Preview]
  G --> M[7 Merge<br/>aal2, PUT merge sha=head, squash]
  M --> R[8 Redeploy + confirm<br/>/version.json commit = merge SHA]
  V -. every step .-> AU[(audit_events)]
```
| Step | Where | Control | Built in |
|---|---|---|---|
| 1 Propose | Browser (Gemma) or developer machine (Claude Code, branch `agent/cc-<slug>`) | Strict JSON. Gemma proposals are limited to classes A/A+. Qwen has no proposal path (ADR-0014 §3) | WP5.1 |
| 2 Validate | Browser (UX), then `POST proposals` (authoritative) | §2–§4 with the shared policy module (§11); the server re-reads the files at the base SHA | WP1.8, WP5.1, WP5.2 |
| 3 Diff | Server computes the result; the browser renders a line diff as text (ported example 02, P-7) | Failures shown, never repaired | WP5.1 |
| 4 Approve | `POST proposals/{id}/approve` | `super_admin`, `aal2`, body `{proposalId, contentHash, baseSha}` must equal the stored row (§6) | WP5.2 |
| 5 Commit | `POST proposal-commit` | Conditional claim, branch from `baseSha`, serial `PUT contents`, PR, re-read of the written content at the head SHA (§8) | WP5.2 |
| 6 Gate | GitHub Actions + Netlify | `build` required (ruleset); `path-policy` from the base branch (WP5.3); Deploy Preview has no secrets (ADR-0009) | WP5.3 |
| 7 Merge | `POST proposal-merge` | Class re-check from the real file list, checks for the exact head SHA, `PUT …/merge` with `sha` pinned, squash (§9) | WP5.2 |
| 8 Redeploy | Netlify continuous deployment of `main` | Console polls `/version.json` until `commit` equals the merge SHA (§10) | WP1.7, WP5.1 |

Cross-cutting rules (from ADR-0008/0009, restated so this ADR is self-contained):
- Every privileged function starts with `requireRole(req, 'super_admin')`. List and propose (`proposals` create) accept
  `aal1`. Approve, reject, commit and merge require `aal2`. Reject needs `aal2` because it writes to GitHub
  (`PATCH pulls`); this is Zara's ruling, and ADR-0008 (a) is aligned to it.
- An exact `Origin` allowlist applies.
- Functions fail closed (ADR-0009 D3). Absent production-only configuration (secrets, `ALLOWED_ORIGIN`, the build
  commit constant) returns **503 `not_configured`**. A kill switch that is not the jsonb boolean `true` (missing row,
  string, read error, or `AGENT_PIPELINE_ENABLED` not `true`) returns **503 `pipeline_disabled`**. There is no runtime
  context check.
- Missing `aal2` on approve, reject, commit or merge returns **403 `aal2_required`**, which drives the step-up UI
  (ADR-0008).
- Previews run in demo mode (owner-approved), so the pipeline exists on production only.
- The `agent_proposals` table is created in migration `0002` (WP5.2). Its columns follow §6–§7 and §12.
- Every action is disabled offline, with no queue.
- Privileged write calls carry `X-AeroTrack-Client-Commit`. A value different from the function's own build commit
  returns 409 `client_outdated` (version contract §5).
  - The header is client-supplied. It is a **stale-client guard only, never an authorization control**
    (threat model TA-FN-07).
  - The function's own commit is a constant generated at build from the same computed value as `__APP_COMMIT__`. It
    is not read from `COMMIT_REF` at runtime.
  - A constant that is missing or `"local"` in production → 503 `not_configured`.

### 2. Proposal format and strict parsing
The model returns exactly one JSON object and nothing else:
`{"summary": string 1–200, "rationale": string ≤ 1000, "risk": "low"|"medium"|"high", "edits": [1–3 × {"path", "search", "replace"}]}`.
- The keys are exactly these: no extra or missing keys at either level.
- `search` is 8–2000 characters, with at least 8 non-whitespace-trimmed characters. `replace` is ≤ 4000 characters.
- The trimmed output must start with `{` and end with `}`. Prose, Markdown fences and trailing text are rejected.
- The tolerant parsers (`web/src/lib/agentParser.ts`, `parseGeneratedAgent` in `web/src/ai/prompts.ts`) are **never**
  used for proposals.
- Edits to the same path apply in order. Each `search` must occur exactly once (overlapping occurrences count) in the
  text current at that point.
- The replacement is a plain slice, never a regex replacement, so `$&` patterns stay literal.
- The server stores `generator` (`gemma-4-e2b` | `claude-code`) as **informational only**. Its authority comes from
  the class rules (§5), not from this label.

### 3. Canonical paths and risk classes (the policy)
**Canonicalisation, app proposals (A2-S-06, Zara §5).** Reject; never repair:
1. Non-empty and ≤ 200 characters.
2. No control, soft-hyphen, zero-width, bidi (U+202A–202E, U+2066–2069, U+061C), word-joiner or BOM characters.
3. Already NFC: a non-NFC path is rejected, not normalised.
4. No leading `/`, `\`, `%`, `//`, `..` or `./`, and no segment starting with `.`.
5. Matches `^[a-z0-9][a-z0-9._/-]*$` (lower case only; this also rejects homoglyphs).
6. Not a folder.
7. The GitHub contents response for the path at the base SHA must be `type: "file"` (not a symlink or submodule).

**Canonicalisation, PR file lists** (Claude Code branches, `pulls/{n}/files`). The same rules apply, but upper case is
allowed (`^[A-Za-z0-9][A-Za-z0-9._/-]*$`) because application code uses PascalCase file names. A file whose name fails
these rules is Class C.

**Matching.** Class C is matched on the **lower-cased** path, so `Claude.md` is still `CLAUDE.md` on macOS and Windows
checkouts. C is checked first and always wins. Anything that matches no class is C (deny by default).

| Class | Paths (glob, `**` = any depth) | Extensions | May propose | App may merge? |
|---|---|---|---|---|
| **C** security-sensitive, records, executed code | `.github/**`, `netlify.toml`, `**/package.json`, `**/package-lock.json`, `**/.npmrc`, `scripts/**`, `web/scripts/**`, `web/netlify/**`, `supabase/**`, `web/src/auth/**`, `web/src/config/**`, `web/src/ai/**`, `web/src/agentChanges/**`, `web/src/agents/**`, `web/src/pwa/**`, `web/src/integrations/**`, `web/src/main.tsx`, `web/src/pages/AgentConsolePage.tsx`, `web/src/pages/agentConsole/**`, `web/shared/**`, `web/public/**`, `web/index.html`, `web/vite.config.ts`, `web/eslint.config.js`, `web/tsconfig*.json`, `web/release-flags.json`, existing tests (`**/*.{test,spec}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}`, `web/src/test/**`), `web/e2e/**`, `.claude/**`, `CLAUDE.md`, `README.md`, `**/.gitignore`, `.gitattributes`, `**/.env*`, `docs/decisions/**`, `docs/security/**`, `docs/devops/**`, `docs/research/**`, `docs/architecture/**`, `docs/interviews/**`, `docs/plans/**`, `docs/reviews/**`, `docs/assignment-2/**`, `docs/0*-*.md`, `docs/1[0-3]-*.md`, `docs/test-report.md`, `docs/security-review.md`, `docs/agent-execution-log.md`, `docs/handoffs/**`, `docs/agent-changelog.md`, `docs/expert-roster.md`, `knowledge/*/README.md`, `knowledge/*/examples/**`, any non-`.md` file under `knowledge/`, **anything unmatched** | any | Claude Code only | **Never.** `proposal-merge` refuses with "Requires manual review on GitHub"; the owner merges by hand after reading the diff |
| **B** application code | `web/src/{pages,components,domain,lib,hooks,data,styles,theme,content}/**`, `web/src/App.tsx` (after the C exclusions above) | `.ts`, `.tsx`, `.css` | **Claude Code branches only** | Yes, with the B gates (§4.4) and the typed confirmation "I reviewed the diff and the preview" |
| **A+** agent-read text | `knowledge/<agent>/<name>.md` (not README, not `examples/`); every other `docs/**/*.md` not in C | `.md` | Gemma (≤ 3 edits), Claude Code | Yes, with the injection-heuristic gate (§4.3), a whole-file diff and the typed confirmation "I reviewed the whole file" |
| **A** content as data | `web/src/content/<name>.json` (Step 15 target), `web/src/styles/tokens.css` | `.json` / that one file | Gemma (≤ 3 edits), Claude Code | Yes, `super_admin` in the app |

**PR-level classification** (server, at merge, from the real file list):
- The PR class is the highest class over every file. Both `filename` and `previous_filename` (renames) are classified.
- A `removed` file counts at its own class.
- A test file with status `added` under `web/src/**` counts as B. A test file that is `modified`, `removed` or `renamed` counts as C.
- The app's own branches (`agent/app-*`) may contain only A/A+ files with status `modified`. Anything else sets the
  proposal to FAILED.
- The class is **never** taken from the branch name or the PR body.

**Brief checklist (WP1.4 acceptance).** Every entry the brief requires is in Class C above:
- `.github/**`, `netlify.toml`, `package*.json`, `.npmrc`, `scripts/**`, `web/netlify/**`, `supabase/**`
- `web/src/{auth,config,ai}/**`, `web/shared/**`, `web/public/**`, `web/index.html`, `web/vite.config.ts`, `web/eslint.config.js`, `web/tsconfig*.json`
- existing tests, `web/e2e/**`
- `.claude/**`, `CLAUDE.md`, `.gitignore`, `.gitattributes`
- `docs/decisions/**`, `docs/security/**`, `docs/devops/**`, `docs/research/**`, `docs/architecture/**`, `docs/interviews/**`, `docs/0*-*.md`, `docs/1[0-3]-*.md`
- `knowledge/*/README.md`, non-`.md` under `knowledge/`
- Also listed explicitly: `web/release-flags.json` (version contract §2)
- 2026-12-13 (WP1.8 review, orchestrator ruling): `docs/handoffs/**`, `docs/agent-changelog.md` and `docs/expert-roster.md` moved from A+ to C, because records must not be agent-editable; the test globs now also cover `*.spec.*` (Zara WP1.8 #8).

### 4. Content rules per class (run in the browser and again on the server)
**4.1 All classes, on the resulting file:**
- The file is ≤ 200 KB in UTF-8.
- An edit may not **add** hits for the secret patterns (the `scripts/secret-scan.sh` set plus `sb_secret_`), the
  guardrail wording (`airworthy`, `return to service`, `eligible for installation`, `serviceable for flight`,
  `approved for return`) or, for A+, the injection heuristics. "Add" means the hit count in the result is greater
  than in the base file.
- Scanning the result, not only the `replace` text, catches words assembled across the edit boundary
  (example 01: `air| status B: worthy` with an empty replacement).
- Hits already in the base file are shown, not blocked. Some guardrail documents quote the forbidden words on purpose.

**4.2 Class A, `web/src/content/*.json`** (generic rules; the typed per-file parser and CI shape test come from WP4.2):
- The resulting text parses as JSON. The top level is an object; nesting depth is ≤ 6.
- Keys match `^[a-zA-Z][a-zA-Z0-9_]{0,40}$`. Duplicate keys are rejected (a small key scanner, since `JSON.parse`
  keeps the last one).
- Every string is ≤ 500 characters, with no URL-like text (`scheme:`, `www.`, `//host`), no `<` or `>`, and no
  invisible or bidi characters.
- Leaf values are strings, numbers, booleans or null.
- Rendered only as React text.

**4.2b Class A, `web/src/styles/tokens.css`** (Zara §5, restricted grammar):
- Only the **values of existing** custom properties may change. With every value masked, the base and the result
  must be identical: no new selectors, properties, at-rules or comments.
- Each changed value matches one of:
  - a hex colour `#[0-9a-fA-F]{3,8}`;
  - `rgb()`, `rgba()`, `hsl()` or `hsla()` with numeric arguments;
  - a number with an optional unit (`px|rem|em|%|vh|vw|ms|s`);
  - `var(--name)`;
  - for `--font-*` properties only, a font list of `[A-Za-z0-9 ,'-]`.
- `url(`, `@`, `{`, `}`, `;`, `\`, `/*`, `<`, `>`, `!important` and `expression` are rejected.
- **Alpha channels:** colours with alpha (`#rgba`, `#rrggbbaa`, `rgba()`, `hsla()`, and `/ alpha` syntax) are rejected
  for every token in a contrast pair below. Elsewhere they are allowed. Contrast is therefore always computed on
  opaque colours.
- WCAG 2.1 contrast of at least 4.5:1 is checked in light and dark for the **compliance banner**
  (`--warning` text on `--warning-bg`; `.disclaimer-banner` in `web/src/styles/layout.css`), `--text`/`--bg`, `--text`/`--surface`,
  `--text-muted`/`--surface`, `--primary-contrast`/`--primary`, `--sidebar-text`/`--sidebar-bg`, and each
  `--{success,warning,danger,info,neutral}` on its `-bg`.

**4.3 Class A+ injection heuristics** (Zara A2-S-04). A new hit in the resulting file blocks an app proposal; on a
Claude Code PR it makes the PR Class C (manual merge on GitHub). The patterns:
- "ignore/disregard previous instructions/rules", "you are now", "system prompt", "when you read this";
- shell and tool verbs (`curl`, `wget`, `bash`, `sh -c`, `npx`, `node -e`, `rm -rf`, `gh pr`, `gh api`, `git push`);
- shell code fences;
- URLs;
- HTML comments (hidden text).

These are heuristics, not a proof (`[ASSUMPTION]` that small edits rarely need these words). The A+ review shows the
whole file, not only the hunk.

**4.4 Class B gates** (Claude Code PRs; patch text from `pulls/{n}/files`):
- ≤ 20 files and ≤ 800 changed lines. A file without a `patch` (binary or too large) is refused.
- Added lines may not introduce `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, `fetch(`,
  `XMLHttpRequest`, `import.meta.env`, `localStorage`, `sessionStorage`, `document.cookie`, `window.open`, or an
  `import` that is neither relative nor a dependency already in `web/package.json` at the base SHA.
- Tests may be added, not modified (§3).
- CI must be green for the exact head SHA, and the owner opens the Deploy Preview before the typed confirmation.

### 5. Who generates what
| Generator | Classes | Route | Enforcement |
|---|---|---|---|
| Gemma 4 E2B (in browser, verified model, WebGPU) | A, A+ | `agent/app-<uuid>` via the app functions | Browser: the proposal path exists only for a verified Gemma engine (ADR-0014 §3). Server: an app proposal containing B or C paths is refused whatever `generator` says |
| Qwen2.5-0.5B | none | none | No proposal prompt, no proposal button; tests assert that the Qwen engine id is rejected with "Code proposals need Gemma 4 (WebGPU)" |
| Claude Code subagent (developer machine, owner's login) | A, A+, B (C only for manual GitHub merge) | `agent/cc-<slug>` branch + PR pushed from the developer machine; the console reads it through `agent-prs` | Server classes from the real file list (§3); Class C refused in-app; Claude Code deny rules are Quinn's proposal (SD-4), pending owner approval |

### 6. Branches and approval binding (A2-S-05)
- Branch prefixes: `agent/app-<uuid v4>` for app proposals (created only by `proposal-commit`) and
  `agent/cc-<slug>` for Claude Code (`slug` matches `^[a-z0-9-]{3,48}$`). A `cc` branch can never pose as an app
  proposal, because the DB row ties proposal ↔ branch ↔ head SHA.
- **Content hash (app proposals):** SHA-256 (hex) of the UTF-8 bytes of the canonical string returned by the policy
  module's `contentHashInput()`. Fixed key order:
  `{"v":1,"proposalId":…,"baseSha":…,"edits":[{"path","search","replace"}…],"results":[{"path","sha256"}…]}`.
  The `results` hashes are of the resulting files as the **server** computed them at `baseSha`. The browser computes
  the same string with the same module, so a mismatch is visible before approval.
- **Approve body:** `{proposalId, contentHash, baseSha}`, with unknown fields rejected. The server compares both values
  with the stored row inside the conditional update (§7). On any mismatch it returns 409 `approval_mismatch`.
- **Claude Code PRs:** `agent-prs` imports a PR only if all of these hold:
  - `head.ref` matches `^agent/cc-[a-z0-9-]{3,48}$`;
  - the head repo equals the base repo;
  - the base is `main`;
  - the PR is open.

  Any other PR (for example the A2 working-branch PR) is not importable; only the owner merges it, on GitHub.
  Importing a PR creates a row bound to `{proposalId, prNumber, headSha, filesHash}`.
  `filesHash` is the SHA-256 of the sorted lines `status␠filename␠previous_filename␠sha` from the full file list.
  Approval sends all four values.

### 7. Server state machine (conditional updates)
States: `PENDING_REVIEW → APPROVED → COMMITTING → COMMITTED → CHECKS_GREEN → MERGING → MERGED`. Terminal side
exits: `REJECTED`, `STALE`, `FAILED`.

| From | Event (function) | To | Guard |
|---|---|---|---|
| none | submit (`POST proposals`) | PENDING_REVIEW | `super_admin`. Server re-validation at `baseSha` passes. `baseSha` equals the current `main` head read by the server, otherwise 409 `base_moved` (the client re-runs validation) |
| PENDING_REVIEW | approve | APPROVED | `aal2`; binding equal (§6) |
| PENDING_REVIEW, APPROVED, COMMITTED, CHECKS_GREEN | reject | REJECTED | `aal2`; closes the PR if one exists (`PATCH pulls/{n}` `state: closed`) |
| APPROVED | commit (claim) | COMMITTING | `aal2`; the `main` head still equals `baseSha`, otherwise → STALE |
| COMMITTING | commit done | COMMITTED | Branch, serial writes, PR and content re-read all succeed (§8), otherwise → FAILED |
| COMMITTED | refresh checks | CHECKS_GREEN | Every required check succeeded for the recorded head SHA (§9.4) |
| CHECKS_GREEN | merge (claim) | MERGING | `aal2`; every §9 precondition holds |
| MERGING | merge done | MERGED | GitHub returns `merged: true`; record `mergeSha` |
| COMMITTED, CHECKS_GREEN, MERGING | head moved, or `main` moved under the strict up-to-date rule | STALE / FAILED | Head SHA differs → FAILED (`head_moved`, possible tampering). Base moved → STALE |
| STALE | refresh proposal | none (a **new** row in PENDING_REVIEW with `supersedes = id`) | Full re-validation at the new head. The old row stays STALE, and approval is required again |

- Every transition is one statement:
  `UPDATE agent_proposals SET status = $to, … WHERE id = $id AND status = $from [AND content_hash = $h AND base_sha = $b] RETURNING id`.
  Zero rows returns 409 `conflict`. Double clicks, replays and races therefore produce at most one commit and one merge.
- A claim older than 5 minutes (a function crash) may be resumed by the same action. Branch creation and writes
  are idempotent (§8).
- The app never calls GitHub's "update branch". That would create a new head the approver never saw.

### 8. Commit with exact content verification
1. `GET contents/{path}?ref=baseSha` for each path. The response must be `type: file`; record the blob `sha`.
   Re-apply the edits server-side and compare with the stored result hashes.
2. `POST git/refs` with `refs/heads/agent/app-<uuid>` at `baseSha`. On 422 "exists", read the ref. Resume only if it
   points at `baseSha` or at a commit this row recorded; otherwise → FAILED.
3. `PUT contents/{path}` **serially**, with `branch`, the base blob `sha` (so GitHub refuses a concurrently changed
   file), and the message `agent(app): <summary> [proposal <id>, approved by <uuid>]`. No email anywhere.
4. `POST pulls` (head `agent/app-<uuid>`, base `main`). The body carries the proposal id, the content hash and the
   approver uuid.
5. **Verify:** read the PR (`head.sha`), then `GET contents/{path}?ref=<head.sha>` for every path. The decoded bytes
   must equal the server-computed results exactly. Record `headSha`. A mismatch → FAILED.

### 9. Merge (SHA-pinned squash; A2-S-01, A2-S-05)
Preconditions, all re-read from GitHub at merge time:
1. The row is `CHECKS_GREEN`, the binding is intact, the kill switch is on, the caller has `aal2`, and the client
   commit matches.
2. `GET pulls/{n}`:
   - `state: open`, `base.ref: main`, `head.ref` equals the recorded branch;
   - `head.repo.full_name` equals the base repository (no forks);
   - `head.sha` equals the recorded `headSha`;
   - `mergeable: true` and `mergeable_state: clean` (exact values `[NEEDS VERIFICATION]` against the GitHub docs).
3. `GET pulls/{n}/files`:
   - paginated with `per_page=100` until a short page;
   - the listed count must equal the PR's `changed_files`; refuse at 3000 or more (API listing cap `[REPORTED]`, `[NEEDS VERIFICATION]`);
   - re-classify (§3). App PRs must show exactly the approved paths, all `modified`. Class C → refuse.
4. `GET commits/{headSha}/check-runs`:
   - the required names (`build`, plus `path-policy` once WP5.3 is on `main`) each have a latest run that is
     `completed` with conclusion `success` and `app.slug: github-actions`;
   - no other check run concluded `failure`.
5. `PUT pulls/{n}/merge` with `{sha: headSha, merge_method: "squash", commit_title, commit_message}`. GitHub refuses
   when the head moved. 405/409 → STALE or FAILED, never retried automatically. Record `mergeSha` from the response.

GitHub wrapper allowlist (`_lib/github.ts`, WP5.2):
- **GET:** contents, git ref, pulls, pulls files, check-runs.
- **POST:** git/refs, pulls.
- **PUT:** contents, pulls merge.
- **PATCH:** pulls, `state: closed` only. This is the one addition to Zara §4's list, needed for "reject closes the PR".
  Constraints, each with a WP5.2 test:
  - the body is exactly `{"state":"closed"}`: no `title`, `body` or `base` (a `base` change would retarget the PR);
  - the PR number comes only from the proposal row, never from the request;
  - the PR must be open, from the same repository, with `head.ref` starting `agent/`.

### 10. Redeploy confirmation
After `MERGED`, the console polls `/version.json` as the contract specifies
(`docs/architecture/version-json-contract.md` §4). It reports "Deployed <sha7>" only when `commit` equals `mergeSha`
and `context` is `production`. It never claims a deploy on a timeout or on a different SHA.

### 11. Shared policy module (OD-15, P-6)
- **Location and format:** `web/shared/agentPolicy.mjs` (plain ECMAScript module) plus its declarations in
  **`web/shared/agentPolicy.d.mts`**.
  - Measured 2026-12-13 with TypeScript 6.0.3 and `moduleResolution: "bundler"` (this repository's setting): a
    sibling `agentPolicy.d.ts` is **ignored** for a `.mjs` import (TS7016). `.d.mts` is picked up and type-checks
    callers. The plan's "`.d.ts`" therefore becomes `.d.mts`.
  - Node 22.23.5 imports the `.mjs` directly (`node -e "import(…)"`, scratch probe).
- **Constraints:**
  - Zero imports (no `node:*`, no DOM APIs beyond `TextEncoder`).
  - Pure, deterministic functions.
  - No hashing inside the module: the browser uses the in-house SHA-256 (ADR-0014), the functions use `node:crypto`.
    Both hash the same `contentHashInput()` string.
- **Consumers:**
  - the browser (Vite, via `tsconfig.app.json` `include: ["src", "shared"]`, WP1.8);
  - the Netlify Functions (relative import, bundled at deploy; `[NEEDS VERIFICATION]` in WP5.2 with the real bundler);
  - the `path-policy` workflow (WP5.3), which runs `node` on the **base-branch** copy and never on the PR's.
- **Exports (contract for WP1.8):** `POLICY_VERSION`, `LIMITS`, `canonicalisePath(raw, mode: 'app'|'pr')`,
  `classifyPath(path)`, `classifyPrFiles(files)`, `validateProposal(rawText, readFileAtBase)`,
  `scanResultingFile(path, baseText, resultText)`, `contentJsonProblem(text)`, `tokensCssProblem(baseText, resultText)`,
  `contentHashInput(row)`. Every rejection carries a stable `code` and a plain-English `reason`.
- **Reference behaviour:** `knowledge/agent-console-engineer/examples/01-validate-and-apply-proposal.example.mjs`.
  WP1.8 ports it and adds Zara's §9.5 abuse set as tests.
- The module is Class C itself, so an agent cannot relax its own policy through the app.

### 12. Audit
Each step appends an `audit_events` row: actor uuid, action, proposal id, class, base, head and merge SHA, PR number,
result code and time. No email, token, file content or GitHub response body is stored. Only hashes and SHAs.

Actions:
- `proposal.created`, `proposal.validation_failed` (authenticated callers only)
- `proposal.approved`, `proposal.rejected`
- `proposal.commit_started`, `proposal.committed`, `proposal.checks_green`
- `proposal.merge_refused` (with reason), `proposal.merged`
- `proposal.stale`, `proposal.failed`, `proposal.refreshed`
- `pr.imported` (Claude Code)

### 13. What the app never does
- Write to `main`.
- Merge Class C.
- Call "update branch".
- Auto-repair a proposal.
- Execute or render model output as HTML.
- Give the model a tool, a URL or a credential.
- Use the tolerant parsers.
- Queue a privileged action offline.

## Rationale
- **Classes A/A+/B/C** let the owner ship real functional change (Class B through Claude Code) without giving the app
  power over CI, configuration, auth or its own policy. This is Zara SD-1, accepted by the owner as OD-12.
- **Approval bound to content and SHAs, plus a SHA-pinned merge,** removes the TOCTOU window. A push after approval
  changes `head.sha`, and GitHub refuses the pinned merge.
- **A new proposal row on refresh** keeps each approval immutable and auditable. Re-approving in place would mean
  mutating the very fields the approval is bound to.
- **One zero-dependency `.mjs` module** is the only form that runs unchanged in Vite, Netlify Functions and Node 22
  without a build step or a new package (P-7).

**Where this ADR is stricter than the interviews** (for Zara's and Viktor's review):
1. **All agent-readable Markdown is A+,** not only `knowledge/**` and three `docs/` folders. CLAUDE.md rule 5 and every
   agent prompt tell agents to read `docs/`, so no `docs/*.md` can be assumed unread. The heuristics cost little on
   small edits.
2. **Extra Class C entries:**
   - `web/scripts/**` (build scripts, including the version.json writer and the LiteRT copy);
   - `web/src/{agentChanges,agents,pwa,integrations}/**`, `web/src/main.tsx` and the Agent Console page (the pipeline
     itself, the agent definitions and SW registration);
   - `docs/{plans,reviews,assignment-2}/**` and the record documents (peer-review and test evidence must not be
     agent-editable);
   - the root `README.md`;
   - `knowledge/*/examples/**` (CI executes them).
3. **Lower-case-only app paths** and **case-insensitive Class C matching.**
4. **Resulting-file scans use a "no new hits" rule.**
5. **Injection hits on a Claude Code A+ PR escalate it to manual merge.** They are not handled by a confirmation click.

## Consequences
**Positive:**
- The three High pipeline findings (A2-S-01, -05, -06) and the app side of A2-S-04 have concrete, testable controls.
- One policy, one set of tests, three consumers (OD-15).
- Step 15 is Class A: the lowest-risk path, JSON as data.

**Negative:**
- The app can change little on its own. Most functional change needs Claude Code and a B review, and anything
  touching configuration needs a manual GitHub merge.
- While `main` moves, the strict up-to-date rule produces STALE proposals that need re-approval.
- Heuristic false positives on A+ (for example a doc that legitimately mentions `curl`) push the edit to Claude Code
  and a manual merge.

**Follow-up by WP:**

| WP | Follow-up |
|---|---|
| WP1.8 | Module, `.d.mts`, `tsconfig.app.json` include, tests including §9.5 |
| WP1.9 | Verified Gemma required for proposals |
| WP4.2 | `how-it-works.json` with its typed parser and CI shape test |
| WP5.1 | Console, strict parser, diff, controls |
| WP5.2 | Functions, state machine, GitHub wrapper, mocks |
| WP5.3 | `path-policy` workflow |
| WP1.11 | Quinn aligns the `agent-change-pipeline` skill with this ADR |

## Compliance and security notes
- Guardrail wording is scanned on every resulting file (aviation-compliance-guardrails). How It Works content stays
  neutral; Harald reviews it in WP6.3.
- Model output is untrusted (LLM05). Repository text in prompts is quoted data with the guardrails restated after it
  (LLM01; `knowledge/agent-console-engineer/examples/03-proposal-prompt.md`). The model has no credential and no
  tools (LLM06).
- **Residual risks:**
  - The heuristics are bypassable by paraphrase. The A+ whole-file review and the owner's judgement remain the
    control `[ASSUMPTION]`.
  - With a PAT on the owner's account, GitHub cannot require a second reviewer (A2-S-20, SD-2). The functions and
    the manual Class C rule enforce the classes.
  - Claude Code sessions with the owner's own `gh` credential can bypass the app (A2-S-02). This depends on the SD-4
    deny rules, an owner decision (P-0).
- Synthetic data only. This ADR contains no credential, token or hostname beyond the public A2 URL already in the
  repository.
