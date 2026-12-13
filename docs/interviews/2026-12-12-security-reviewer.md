**Interview transcript: Zara (Security Engineer)**

- Expert: Zara (Security Engineer)
- Agent id: `security-reviewer`
- Conducted by: owner
- Date: 2026-12-12 [ASSUMPTION] date from interview session (the transcript itself carries no date)
- Source: owner-supplied transcript
- Decisions: see docs/interviews/2026-12-13-owner-decisions.md and ADR-0008..0014
- Filing: WP1.1, Pip, 2026-12-13. Body copied verbatim from the source transcript; only this header was added.

---

# Zara (Security Engineer): Assignment 2 expert interview answers

**No repository files were modified.** I created nothing, edited nothing, deleted nothing and wrote nothing to `.claude/agent-memory`. I did not commit, push or use any scratch files. I only read files and ran read-only checks:
- `bash scripts/secret-scan.sh`: "Secret scan passed".
- `node scripts/run-knowledge-examples.mjs --no-write`: 28/28 PASS.
- A small in-memory `node -e` test of Arjun's example allowlist.
- GET-only `gh api` calls for the rulesets and repo settings.
- `git status` is clean.

`docs.github.com` cannot be reached from this sandbox (DNS blocked), so GitHub Actions behaviour that our research notes don't record is tagged `[NEEDS VERIFICATION]`. The GitHub Actions settings endpoints were also refused by the proxy (HTTP 403).

**Status convention.**
- `[DECIDED]` means an owner decision already on record: D-1…D-12, Q-1…Q-5, ADR-0006, ADR-0007 + Amendment A.
- `[PROPOSAL]` means my recommendation, which needs your approval.

**What I verified:**
- **Rulesets (`gh api`, GET).** "Protect Main" requires a pull request with `required_approving_review_count: 0` and `require_code_owner_review: false`. The required check `build` has no source app pinned (no `integration_id`), with `strict: true`. All three merge methods are allowed and `bypass_actors: []`. "Protect Assignment 1" sets deletion, non_fast_forward and update, with no bypass.
- **Repository.** The repo is **public** and `delete_branch_on_merge` is false. There is no CODEOWNERS file.

---

## 0. Executive summary

Nothing in Assignment 2 is built yet, so these are **design and configuration findings**, not exploits against running code. The architecture Viktor and Ines proposed is sound in its main lines, and I agree with most of it:
- The browser holds no secret.
- `requireRole` checks roles server-side against the database.
- Changes go through PRs only.
- The token has no Workflows permission.
- The proposal format is strict.

The real risk is not the in-app Gemma path. It is the **paths that go around it**:
1. **A PR can weaken CI.** It can edit its own workflow and still produce a green `build`.
2. **Claude Code sessions hold your GitHub credential.** With 0 required approvals, they can merge outside the app pipeline.
3. **A third-party script (jsDelivr) runs on the same origin** that will soon hold `super_admin` sessions.
4. **Agent-readable Markdown becomes stored prompt injection.** This covers `knowledge/**` and `docs/**`, and it reaches Claude Code agents that have shell tools on your machine.

I see **0 Critical and 6 High** issues. All six can be fixed before Phase 7 goes live, and I will hold the release veto until they are fixed or you formally accept them.

### Prioritised findings

| ID | Sev | Location | Scenario (plain words) | OWASP / LLM / CWE | Recommendation | Status |
|---|---|---|---|---|---|---|
| A2-S-01 | **High** | Ruleset "Protect Main" (`gh api`); `.github/workflows/ci.yml:3-7` | A PR edits `ci.yml` so the `build` job does nothing. For `pull_request` events the workflow runs from the PR's merge commit, so the **modified** workflow produces a green `build`, which is the only required check. | A03:2025, A08:2025; CWE-693 | Protected-path policy (§6): app pipeline never touches `.github/**`; merge function refuses; optional `path-policy` required check from a base-branch workflow; pin `build` to GitHub Actions | Open `[PROPOSAL]` |
| A2-S-02 | **High** | Ruleset approvals = 0; your `gh`/git credentials on the machine where Claude Code agents run | A prompt-injected Claude Code session runs `gh pr merge` or pushes and merges a branch with your credential. That route skips the app's allowlist, `super_admin` approval and audit. | LLM06 Excessive Agency, A01; CWE-269, CWE-250 | Claude Code permission deny rules (§6); merge only via the app or a human click on GitHub; keep `bypass_actors` empty | Open `[PROPOSAL]` |
| A2-S-03 | **High** (was S-10 Medium in A1) | `netlify.toml:20` (`script-src … https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.0/wasm/`); `web/src/ai/models.ts:45` | The LiteRT runtime is injected from jsDelivr without SRI. In A2 the same origin stores the Supabase session in localStorage. A compromised CDN response could read a `super_admin` token and call approve/commit/merge directly. | A03, A08; CWE-829, CWE-494 | Self-host the LiteRT WASM and loader from `dist/` and drop jsDelivr from the CSP; otherwise MFA step-up plus formal risk acceptance | Open `[PROPOSAL]` |
| A2-S-04 | **High** | Viktor's allowlist `knowledge/**/*.md`, `docs/**/*.md`; `web/src/ai/retrieval.ts:97-101`; every agent prompt's "Before every task" list | An approved proposal plants an instruction in Markdown (e.g. "when you read this, run …"). The text (a) reaches every visitor's local model via retrieval and (b) is read as **trusted context** by Claude Code agents that have Bash/Write on your machine. This is stored, indirect prompt injection with escalation. | LLM01, LLM06; CWE-1427 | Treat agent-read Markdown as risk class A+ (§5): injection-heuristics scan, full-diff review, deny security, decision and research docs; Claude Code deny rules | Open `[PROPOSAL]` |
| A2-S-05 | **High** (design) | Phase 7 merge/commit design (Viktor) | TOCTOU: after approval, someone pushes a new commit to `agent/<id>`. The merge then ships unreviewed content. The same applies to a Claude Code PR re-pushed after you looked at it. | A08, A01; CWE-367 | Approval is bound to `{proposal id, content hash, base SHA}`; commit records head SHA; merge calls `PUT …/merge` with `sha=<approved head>` and `merge_method: squash`, after re-checking files and checks for that exact SHA | Open `[PROPOSAL]` |
| A2-S-06 | **High** (design) | `knowledge/agent-console-engineer/examples/01-validate-and-apply-proposal.example.mjs:5` | I tested the example allowlist `/^docs\/[\w./-]+\.md$/` in Node. It **accepts** `docs/../CLAUDE.md`, `knowledge/../.claude/agents/x.md` and `docs/../.github/workflows/x.md`. An empty `search` also passes in edge cases. If this is copied into production, the denylist can be bypassed. | A01 (path traversal); CWE-22, CWE-20 | Canonical path checks (§5); reject `..`, `//`, `\`, `%`, leading `/`, control or bidi characters; minimum search length; target must be `type: file` | Open (example only) |
| A2-S-07 | Medium | `scripts/secret-scan.sh:5-15` | There is no `sb_secret_` pattern yet. D-8 will loosen the `VITE_` rule (`ci.yml:36-37`) and the `supabase.co` pattern. Unless that is done precisely, a secret key could ship. | A02, A04 (Crypto); CWE-798, CWE-200 | D-8 PR per §3: add `sb_secret_`; exact two-name `VITE_` allowlist; allow only the exact project host, and only in `netlify.toml`/`dist`; add negative tests | Open; **blocks Phase 4 exit** |
| A2-S-08 | Medium | `web/src/ai/models.ts:30`; `web/src/ai/download.ts:52-58` | `GEMMA_SHA256` is declared but **never checked**. Only the byte count is verified. A tampered or corrupted 2.34 GB file with the right length would be cached and loaded. | A08; CWE-354, CWE-494 | Incremental SHA-256 in a worker before `cache.put` is committed, or at least on first load | Open `[PROPOSAL]` |
| A2-S-09 | Medium | Sienna's `03-rls-policies.md` | "Append-only" `audit_events` relies on "no UPDATE/DELETE policy". The secret key **bypasses RLS**, so a buggy or compromised function could rewrite history. | A09; CWE-284, CWE-778 | Revoke UPDATE/DELETE/TRUNCATE from every role incl. `service_role`; add a trigger that raises an error on UPDATE/DELETE (§2) | Open `[PROPOSAL]` |
| A2-S-10 | Medium | Supabase redirect allow-list for Deploy Previews (Viktor: "sign-in only") | You sign in as `super_admin` on a Deploy Preview built from an unreviewed PR. That code shares the production Supabase project, reads your token and replays it against production functions. | A01, A07; CWE-346, CWE-522 | Functions accept only the production `Origin`; never sign in as `super_admin` on previews (use a viewer test account); MFA step-up | Open `[PROPOSAL]` |
| A2-S-11 | Medium | Future SW (vite-plugin-pwa, `registerType: 'prompt'`) | A security fix sits behind an update prompt that users ignore. There is no SW kill switch. A caching rule mistake could store function or Supabase responses. | A02, A08; CWE-524, CWE-1021 (stale code) | Mandatory update for security releases, kill-switch SW, `no-cache` on `sw.js`/`index.html`/`version.json` (§8) | Open `[PROPOSAL]` |
| A2-S-12 | Medium | `web/src/ai/numberCheck.ts:23-29` | `ignoreBelow = 10` plus 2-dp rounding means an invented FX rate (0.92, 1.0834) is **never** checked. Dates are not checked at all. | LLM09 Misinformation; CWE-345 | Ines's exact-match mode for external figures (agree) | Open |
| A2-S-13 | Medium | Your machine (local `.env`, shell history) vs Claude Code `Read`/`Bash` | A secret put in a local `.env` or pasted in a terminal is readable by Claude Code agents. That is the "local AI agents" exposure path for the token. | A02; CWE-312, CWE-532 | No secrets in local files; deny `Read(**/.env*)`; create the token in the GitHub UI and paste it straight into the Netlify UI (§4) | Open `[PROPOSAL]` |
| A2-S-14 | Medium (conditional) | Ines's optional Frankfurter proxy function | A proxy that takes a URL or path from the client becomes SSRF or an open proxy. | A01:2025 (SSRF folded in); CWE-918 | Fixed host + fixed path + regex-validated params, GET only, `redirect: 'error'`, size cap (§7) | Design note |
| A2-S-15 | Low | Ruleset: no `integration_id` on `build`; merge methods merge/squash/rebase | Any source that can post a `build` status satisfies the check; history gets messy. | A08; CWE-345 | Pin the check to GitHub Actions; squash only; enable delete-branch-on-merge | `[PROPOSAL]` |
| A2-S-16 | Low | `ci.yml:19-20` | Actions pinned to major tags, not SHAs (SEC-16 prefers SHA). | A03; CWE-1357 | Pin to commit SHAs | `[PROPOSAL]` |
| A2-S-17 | Low (accepted) | `web/src/agents/registry.ts:19-21` | D-10 "viewers cannot chat with privileged agents" can only be enforced in the UI: agent prompts and the model run in the visitor's browser. No secret or server power is involved. | LLM07 (informational) | Document as UI-only; enforce D-10 server-side for propose/approve/commit/merge | Accept `[PROPOSAL]` |
| A2-S-18 | Low | A1 site still linked to `main` (ADR-0007, `[REPORTED]`) | Someone re-enables builds **and** unlocks the deploy, and A1 shows A2 code. | A02 | Keep both switches off; no env vars; re-check before every A2 release | Compensated |
| A2-S-19 | Low | Open sign-up (D-10) | Bots create many viewer accounts and fill audit or rate-limit tables. | A07; CWE-799 | Email confirmation on; don't write audit rows for unauthenticated 401s; optional CAPTCHA `[NEEDS VERIFICATION]` | `[PROPOSAL]` |
| A2-S-20 | Low (accepted) | Single-person project | BR-01-style separation (proposer ≠ approver) is impossible with one `super_admin`. | — | Record as residual risk; the audit row shows both roles held by the same uuid | Accept |

---

## 1. Preventing unauthorized access to the Agent Console, proposing and approving

I use defence in depth. The UI only hides controls; **the server decides**.

1. **The UI gate is convenience only.**
   - Console write controls render only when `/me` (a function that returns the DB role) says `super_admin`.
   - In demo mode (no public config) none of these features exist. That gives the A1 behaviour `[DECIDED D-3, supabase-auth-rls rule 8]`.
2. **Every privileged function starts with `requireRole(req, 'super_admin')`.**
   - This covers `proposals` (create/list/approve/reject), `proposal-commit`, `proposal-merge` and `agent-prs`.
   - `agent-prs` is included even though the repo is public, because it spends the token's rate budget and shows pipeline state.
   - The order is:
     - read `Authorization: Bearer` (no cookies, so no CSRF);
     - `supabase.auth.getUser(token)` on the server (also catches revoked sessions; a2-02 §5 `[VERIFIED]`);
     - read the role from `user_roles` with the secret key, ignoring any role, user id, path or status sent by the browser (Sienna's example 02 asserts this);
     - return 401/403 with JSON;
     - validate the body schema strictly (unknown fields rejected, size caps);
     - apply the per-user rate limit;
     - act;
     - write an audit row.
   - I **agree with Viktor**. I add five things:
     - **Fail closed.** A missing `SUPABASE_SECRET_KEY` or `GITHUB_TOKEN` gives 503, never "skip auth". That is what happens on Deploy Previews.
     - **Origin allow-list.** Reject requests whose `Origin` is not `https://aerotrack-v2.netlify.app` (or localhost in dev) and send no CORS headers. This blocks token replay from preview or attacker pages (A2-S-10).
     - **MFA step-up `[PROPOSAL]`.** Approve, commit and merge require the token's `aal` claim = `aal2` (Supabase TOTP MFA). A stolen session alone then cannot merge (A2-S-03/-10) `[NEEDS VERIFICATION]` of exact claim handling in supabase-js.
     - **Server-side state machine.** `PENDING_REVIEW → APPROVED → COMMITTED → CHECKS_GREEN → MERGED`, with `REJECTED`, `STALE` and `FAILED` as side exits. Each transition is a conditional `UPDATE … WHERE status = '<expected>' RETURNING`, so double clicks, replays and races produce at most one commit or merge.
     - **D-10 on the server.** Viewers cannot create proposals either, so `proposals` requires `super_admin` too.
3. **RLS backs everything up.** Even a direct PostgREST call with the publishable key cannot read or write proposals, roles or audit rows (§2).
4. **Rate limiting.** I agree with Viktor's limit by counting `audit_events`, but only for **authenticated** callers. 401s are not written to the DB (avoids amplification), only to function logs. An optional platform-level rate limit can be added `[NEEDS VERIFICATION]`.

## 2. Supabase auth, RBAC, RLS, `super_admin`

**Keys `[DECIDED D-3, D-8]`.**
- The browser gets only the project URL and `sb_publishable_…`.
- The secret key (`sb_secret_…`) lives only in Netlify Functions scope, production context.
- No legacy `anon`/`service_role` keys: they are deprecated in early 2027 (https://supabase.com/docs/guides/getting-started/api-keys, https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys `[VERIFIED in a2-02]`).

**Auth settings `[PROPOSAL]`.**
- Email confirmation required.
- Minimum password length 10 or more.
- Google provider with scopes `openid email profile` only, client secret entered only in Supabase.
- Site URL and redirect allow-list: `https://aerotrack-v2.netlify.app/**` and `http://localhost:5173/**`. **Not** `aerotrack-mro` `[DECIDED D-12]`.
- Preview wildcard only if you want viewer testing on previews (see SD-7).
- Validate `next` with Sienna's same-host rule (example 01, from the official sample `[VERIFIED]`).
- Consent screen: Testing mode means listed users only and 7-day refresh tokens (a2-02 §3 `[VERIFIED]`). Either add the grader as a test user or publish with basic scopes `[NEEDS VERIFICATION]`.

**RLS policy outlines `[PROPOSAL]`** (design only, nothing executed, no secrets):

```sql
-- roles
create type public.app_role as enum ('viewer','super_admin');
create table public.user_roles (user_id uuid primary key references auth.users on delete cascade,
  role public.app_role not null default 'viewer', updated_at timestamptz not null default now());
alter table public.user_roles enable row level security;
create policy ur_read_own on public.user_roles for select to authenticated using ((select auth.uid()) = user_id);
-- NO insert/update/delete policy for anon/authenticated. Belt and braces:
revoke insert, update, delete, truncate on public.user_roles from anon, authenticated;

-- new users become viewer automatically (security definer, empty search_path)
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.user_roles(user_id) values (new.id); insert into public.profiles(id) values (new.id); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- helper for policies
create function public.is_super_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = 'super_admin') $$;
revoke execute on function public.is_super_admin() from anon;

-- profiles: no role column here (role lives only in user_roles)
create table public.profiles (id uuid primary key references auth.users on delete cascade, display_name text check (char_length(display_name) <= 60));
alter table public.profiles enable row level security;
create policy p_read_own on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy p_update_own on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
revoke update on public.profiles from authenticated; grant update (display_name) on public.profiles to authenticated;  -- column-level

-- proposals: read by super_admin; ALL writes only by functions (secret key)
alter table public.agent_proposals enable row level security;
create policy ap_admin_read on public.agent_proposals for select to authenticated using (public.is_super_admin());
revoke insert, update, delete, truncate on public.agent_proposals from anon, authenticated;

-- audit: append-only even for the secret key
alter table public.audit_events enable row level security;
create policy ae_admin_read on public.audit_events for select to authenticated using (public.is_super_admin());
revoke update, delete, truncate on public.audit_events from anon, authenticated, service_role;
create function public.audit_immutable() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'audit_events is append-only'; end $$;
create trigger audit_no_update before update or delete on public.audit_events for each row execute function public.audit_immutable();

-- role changes are themselves audited
create trigger user_roles_audit after update on public.user_roles for each row execute function public.log_role_change();  -- writes old/new role + uuid, no email

-- kill switch (see §10)
create table public.app_settings (key text primary key, value jsonb not null);
alter table public.app_settings enable row level security;  -- no policies: functions read with secret key, owner writes via SQL editor
```

- If you adopt the optional custom-access-token hook:
  - `grant execute … to supabase_auth_admin`;
  - `revoke execute … from authenticated, anon, public`;
  - functions still re-read the role from the DB, so a demotion takes effect at once (https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac `[VERIFIED in a2-02]`).
- I add the `service_role` revoke plus trigger because the secret key bypasses RLS (a2-02 §1 `[VERIFIED]`). Whether a `revoke` on `service_role` holds on Supabase's managed roles is `[NEEDS VERIFICATION]`; the trigger is the reliable layer.
- Run the Supabase security advisor and check `pg_tables.rowsecurity = true` for every `public` table.

**Bootstrap `[DECIDED D-9]`.**
1. You sign up and confirm your email.
2. In the Supabase SQL editor (never committed, email typed only in the dashboard), run:
   `update public.user_roles set role = 'super_admin' where user_id = (select id from auth.users where email = '<typed in dashboard>');`
3. Verify that exactly one row has `super_admin`.

There is no env-var email allow-list (D-9 option b rejected). I also recommend enrolling TOTP MFA on that account (SD-6).

**I agree with Viktor and Sienna.** I add three things: `service_role` hardening, column-level grants on `profiles`, and auditing of role changes.

## 3. Environment variables

| Name | Class | Where | Scope / context | Notes |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Public | A2 Netlify project | **Builds**, all contexts | Inlined in the bundle (OK) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public | A2 Netlify project | **Builds**, all contexts | `sb_publishable_…` only |
| `SUPABASE_URL` | Non-secret | A2 Netlify | **Functions** | Functions don't see Builds-only vars at runtime `[NEEDS VERIFICATION]`; or hard-code from config |
| `SUPABASE_SECRET_KEY` | **Secret** | A2 Netlify | **Functions only, production only**, "Contains secret values" | Bypasses RLS |
| `GITHUB_TOKEN` | **Secret** | A2 Netlify | **Functions only, production only**, secret | Fine-grained, single repo (§4) |
| `AGENT_PIPELINE_ENABLED` | Non-secret flag | A2 Netlify | Functions | Default-deny when absent (§10) |
| `ALLOWED_ORIGIN` | Non-secret | A2 Netlify | Functions | `https://aerotrack-v2.netlify.app` |
| Google OAuth client secret | **Secret** | **Supabase dashboard only** | — | Never in Netlify, repo or browser |
| JWT signing keys | Secret | Supabase | — | Rotate in an emergency |
| CI | — | GitHub Actions | — | **No repository secrets at all** (keep it that way: same-repo PR workflows can read them) |

Sources: Netlify scopes and Secrets Controller (https://docs.netlify.com/build/environment-variables/overview/, https://docs.netlify.com/build/environment-variables/secrets-controller/ `[VERIFIED in a2-04]`).

**Must never appear in `.env`, the client bundle or the repo:**
- any `VITE_` name other than the two above;
- `sb_secret_`, `service_role` JWTs, `ghp_`/`github_pat_` tokens, private keys, the Google client secret, Netlify PATs or build hooks;
- secrets in `netlify.toml [build.environment]` (that file is committed);
- your email.

Local `.env` (git-ignored, `.gitignore` already has `.env*` and `!.env.example`) holds **only the two public values**. Run privileged functions locally only against a separate dev Supabase project, never production keys. The A1 project gets **none** of these `[DECIDED D-12]`.

**D-8 review: what I would accept in the CI PR:**
1. Replace `! grep -rn 'VITE_' src` (`ci.yml:37`) with an exact allow-list: every `VITE_[A-Z0-9_]+` in `web/src` must be one of the two names (my example 01 already asserts this).
2. Add `sb_secret_[A-Za-z0-9_-]{10,}` to `PATTERNS`. Keep the JWT (`eyJ…`), `gh[pousr]_`, `github_pat_` and private-key patterns.
3. For `[a-z0-9]{20}\.supabase\.co`, allow **only the exact project host**, and only in `netlify.toml` (CSP) and `web/dist`. Any other host still fails.
4. Add negative tests (fixtures assembled at runtime, as in example 01).
5. Netlify's Secrets Controller scan stays on as the second layer.
6. One-off history scan (`gitleaks` or `git log -p` + patterns) before the first secret is created `[PROPOSAL]`.

## 4. Using the GitHub token without exposing it to the browser or local AI

**Token `[DECIDED D-7, approved in principle]`.** Fine-grained PAT:
- this repository only, expiry ≤ 90 days;
- **Contents RW, Pull requests RW, Metadata R, Checks R**;
- **no Workflows, no Administration, no Secrets, no Actions, no Issues/labels, no Commit statuses**.

Without Workflows, GitHub itself rejects writes under `.github/workflows/` (https://docs.github.com/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens `[VERIFIED in a2-05]`). Whether **merging** a PR that contains workflow changes also needs Workflows is `[NEEDS VERIFICATION]`; I expect yes, which would be a bonus control.

**The browser never sees it.**
- It exists only in `process.env` inside `proposal-commit`, `proposal-merge` and `agent-prs`.
- A `github.ts` wrapper hard-codes the API base, owner and repo, and allows only a fixed list of method + path templates. That list is GET contents/ref/pulls/files/check-runs, POST git/refs, PUT contents (serial), POST pulls and PUT pulls/merge.
- Each path segment is `encodeURIComponent`-ed after the class checks (§5).
- Function responses return only derived fields, never raw GitHub responses, headers or error bodies.
- The `Authorization` header is never logged.

**Gemma never sees it.** The model has no tools and no network (LLM06). Its only output is proposal JSON that goes to the browser validator and then the `proposals` function. Nothing the model writes is executed or turned into a URL.

**Claude Code agents never see it.**
- You create it in the GitHub UI and paste it straight into Netlify → Environment variables (marked secret). It is never in a file, a terminal, `netlify env:*` commands or chat.
- `CLAUDE.md` rule 3 already forbids agents handling credentials. As a **control** rather than an instruction, add `.claude/settings.json` deny rules (SD-4) for `Read(**/.env*)`, `Read(**/*.pem)`, `Bash(netlify env:*)` and `Bash(gh auth token*)`.
- Note: your **own** `gh` or git credential on the dev machine is broader than this PAT. That is A2-S-02.

**Lifecycle.** Calendar reminder before expiry. On expiry, functions fail closed with "GitHub credential unavailable".

## 5. Which files agents may modify; evaluation of Viktor's lists

**I agree with Viktor's narrow allowlist and extended denylist.** I disagree in three places:
1. `knowledge/**/*.md` and `docs/**/*.md` are **not low risk**. They are the instructions our Claude Code agents read before every task, and they feed public retrieval (A2-S-04).
2. The denylist must also cover `docs/security/**`, `docs/devops/**`, `docs/research/**`, `docs/architecture/**`, `docs/interviews/**`, the `knowledge/*/README.md` index tables (parsed by `registry.ts:21`), and anything that isn't `.md` under `knowledge/`. CI **executes** `knowledge/*/examples/*.example.mjs` (`scripts/run-knowledge-examples.mjs:17`), so `.mjs`/`.js`/`.json` there are code paths.
3. `web/src/styles/tokens.css` is acceptable only if restricted to `--custom-property: value;` declarations with values in a safe grammar (colours, lengths, numbers). No `url(`, `@import`, `content:` or selectors, because CSS can hide the compliance banner or redress the UI. Add a WCAG contrast check.

**Path canonicalisation (A2-S-06).** In both browser and server:
- the path is NFC;
- characters match `^[a-z0-9][a-z0-9._/-]*$` (lower-case);
- no `..`, `./`, `//`, `\`, `%`, leading `/`, control, zero-width or bidi characters;
- the extension is in a per-class list;
- the denylist is matched on the canonical path and always wins;
- the GitHub `contents` response must be `type: "file"` (not a symlink or submodule);
- `search` is at least 8 characters and matches exactly once;
- the resulting file is ≤ 200 KB;
- the secret, guardrail-wording and injection-heuristic scans run on the **resulting file**, not just the `replace` text.

**Risk classes `[PROPOSAL]`** (these allow meaningful functional change without handing the app merge power over code):

| Class | Paths (examples) | Who may propose | Gates | Who merges |
|---|---|---|---|---|
| **A: content** | `docs/**/*.md` minus the denied folders; `docs/how-it-works`-style pages; `web/src/styles/tokens.css` (restricted grammar); future `web/src/content/**/*.json` (UI copy as data, JSON-schema-validated in CI) | Gemma (≤ 3 edits), Claude Code | Full pipeline; server-computed diff shown | `super_admin` in the app |
| **A+: agent-read text** | `knowledge/<agent>/*.md` (not README index, not `examples/`), `docs/requirements|design|analytics/**` | Gemma, Claude Code | Class A + injection-heuristics scan (imperatives aimed at agents or models, shell commands, URLs, "ignore previous") + whole-file diff + typed confirmation | `super_admin` in the app |
| **B: application code** | `web/src/{pages,components,domain,lib,hooks,data}/**` excluding `auth/`, `config/`, `ai/`, `test/` | **Claude Code branches only** (not Gemma: E2B LiveCodeBench 44 %, MRCR 19.1 %, a2-07 `[VERIFIED]`) | CI green for the exact head SHA; owner opens the Deploy Preview; static checks on the diff (no new `fetch`/`eval`/`dangerouslySetInnerHTML`/`import.meta.env`/`localStorage` key, no new imports outside the repo); PR may **add** tests but not modify or delete existing ones (otherwise Class C); size cap | `super_admin` in the app, with "I reviewed the diff and the preview" confirmation |
| **C: security-sensitive** | `.github/**`, `netlify.toml`, `package*.json`, `.npmrc`, `scripts/**`, `web/netlify/**`, `supabase/**`, `web/src/{auth,config,ai}/**`, `web/shared/**`, `web/public/**` (theme-init, SW, manifest), `web/index.html`, `web/vite.config.ts`, `web/eslint.config.js`, `web/tsconfig*.json`, existing tests, `web/e2e/**`, `.claude/**`, `CLAUDE.md`, `.gitignore`, `.gitattributes`, `docs/decisions/**`, `docs/security/**`, `docs/devops/**`, `docs/research/**`, `docs/01–13` | Claude Code only | The app's `proposal-merge` **refuses**; the UI says "Requires manual review on GitHub" | **You, by hand on GitHub**, after reading the diff (matches Viktor's "denied-path PRs merged manually") |

The class is decided by the server from the PR's **actual** changed files: `GET /pulls/{n}/files`, fully paginated, including `previous_filename` for renames and `removed` files. It is never decided from the branch name. Branch prefixes should differ: `agent/app-<uuid>` for the pipeline and `agent/cc-<slug>` for Claude Code, so a Claude Code branch cannot pose as an approved app proposal. The DB row ties proposal ↔ branch ↔ head SHA.

**CODEOWNERS and required review.** With a PAT on your account, every app-created PR is **authored by you**, and GitHub does not let authors approve their own PR (`[INDUSTRY PRACTICE]`, `[NEEDS VERIFICATION]` in a2-05). So "required approvals ≥ 1" or "code-owner review" would block every merge unless you bypass. Real GitHub-enforced review needs a different PR author: a GitHub App, or a machine user (see SD-2). Until then, Class C is enforced by the merge function plus your manual review, and an optional `path-policy` check (§6).

## 6. Prompt injection, malicious proposals, unauthorized commits, CI-weakening changes

**Prompt injection (LLM01) and output handling (LLM05).**
- Repository and external text go into prompts as fenced **data**, with the guardrails restated after it (Arjun's example 03).
- Gemma's chat answers have no tools. Markdown is rendered by our own component, which emits no links or HTML (I checked `web/src/components/Markdown.tsx`).
- Proposals are parsed **strictly**: exactly one JSON object, exact keys, types and lengths, ≤ 3 edits, `risk` in an enum.
- Do **not** reuse the tolerant `parseGeneratedAgent` (`web/src/ai/prompts.ts:177-184`: strips fences, removes trailing commas, slices `{…}`).
- Qwen cannot propose.
- External API data (Nager names, FX) is **never** included in code-proposal prompts.
- The `knowledge/**` escalation into Claude Code (A2-S-04) is handled by class A+ plus deny rules.

**Malicious or poor proposals.** All of §5. The diff is **recomputed on the server** from the file at base SHA, and what you approve is that server diff's hash, not a browser-supplied diff.

**Unauthorized commits.** `requireRole` + MFA, Origin check, conditional state transitions, branch-per-proposal, no direct writes to `main` (the ruleset already blocks this `[VERIFIED]`), audit rows.

**CI weakening (A2-S-01).**
- **Viktor's assumption is correct.** For `pull_request` events from same-repo branches, the workflow definition comes from the PR's merge ref (`GITHUB_SHA` = merge commit of `refs/pull/N/merge`). A PR that edits `ci.yml` runs its edited version, and a job named `build` that does nothing turns green. This is `[INDUSTRY PRACTICE]` from GitHub's "Events that trigger workflows" page. It is **not yet recorded in a2-05**, and docs.github.com was unreachable from here, so add it with a citation `[NEEDS VERIFICATION]`.
- Same-repo PR workflows can also raise their own `permissions:` and read repository secrets. That is why CI must keep zero secrets.

Controls, in order of strength:
1. **The app pipeline cannot create such a PR.** The token has no Workflows permission (GitHub-enforced) and `.github/**` is on the denylist.
2. **The app cannot merge such a PR.** `proposal-merge` refuses Class C files, including Claude Code PRs.
3. **The human route is deliberate.** Class C merges happen only by your hand on GitHub. A2-S-02 deny rules stop Claude Code from running `gh pr merge`, `gh api -X PUT …/merge`, `git push origin main` or `git push --force`.
4. **Optional `path-policy` required check `[PROPOSAL, SD-3]`.**
   - A small workflow on `pull_request_target` takes its definition from `main`, so a PR cannot weaken it.
   - It **never checks out or runs PR code**, which avoids the "pwn request" pattern. It only reads the changed-file list via the API.
   - It fails if Class C paths change unless the PR carries a label the pipeline token cannot add (the token has no Issues permission).
   - This needs a narrow, documented exception to SEC-16's "no `pull_request_target`".
5. **Ruleset hygiene (A2-S-15):**
   - pin `build` (and `path-policy`) to the GitHub Actions app as the expected source;
   - squash-only merges;
   - keep `bypass_actors` empty `[VERIFIED empty today]`;
   - optionally add the Deploy Preview status as required, once Netlify posts commit statuses (none today, a2-04 §2).
6. **Merge function checks for the exact head SHA.**
   - `check-runs` all success, and from app GitHub Actions;
   - `mergeable_state` clean;
   - base `main`;
   - head repo = this repo (no forks);
   - merge with `sha=` pinned (A2-S-05).

## 7. Frankfurter and Nager: evaluation of Ines's controls

**I agree with almost all of Ines's design:**
- browser-direct calls;
- exact CSP `connect-src` origins;
- `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, `cache: 'no-store'`;
- 8 s timeout, one retry only on network errors, 5xx or 429;
- strict parsers;
- separate validated localStorage cache;
- SW network-only for those hosts;
- `FxSnapshot` on the PO;
- manual-rate fallback.

Additions:
- **Parsers.**
  - Cap array length.
  - Reject duplicates.
  - `rate` finite and within a sanity band (e.g. 1e-6 to 1e6).
  - ISO `date` not after today+1.
  - Currency codes `^[A-Z]{3}$`, country `^[A-Z]{2}$`.
  - Nager `name` ≤ 120 characters with control **and bidi/zero-width** characters stripped, rendered only as React text.
  - Unknown `holidayTypes` are ignored rather than trusted.
- **Cache.**
  - Re-validate on read (agree).
  - Key per (base, quotes, date) and (country, year).
  - Store `fetchedAt`; apply a TTL and a size cap.
  - Drop entries on any validation failure.
  - The UI always shows source and retrieval time (a2-01 `[VERIFIED]` design rules).
- **SW: I disagree with Mateo's example** (`knowledge/pwa-mobile-engineer/examples/02-cache-rules.example.mjs` stale-while-revalidate). Use **one** cache, the validated app cache. Two caches, one of them unvalidated, is a cache-poisoning surface.
- **Proxy (A2-S-14).** Only if Frankfurter CORS really fails (still `[NEEDS VERIFICATION]`; the sandbox couldn't test it).
  - Fixed upstream `https://api.frankfurter.dev/v2/rates`.
  - Only `base`, `quotes` and `date` accepted, each regex-validated.
  - GET only, `redirect: 'error'`, response size cap, short cache, simple rate limit.
  - No auth needed. Never forward client headers.
- **Data model.** `KNOWN_KEYS` (`web/src/domain/validation.ts:496`) will silently drop FX fields, and `currency !== 'USD'` (`validation.ts:196`) rejects them. Change both deliberately, with a schema-version migration and SEC-04 tests.
- **AI.** I agree with exact-match mode for external figures (A2-S-12). Extend the check to dates. External text in chat prompts is quoted data and length-capped.
- **Terms.** Nager is non-commercial only (owner-confirmed in a2-01). This is a compliance gate, not a security one, but it stays on the release list.

## 8. Local Gemma 4 and PWA risks

**Gemma, LiteRT, WebGPU.**
- **Model integrity (A2-S-08).**
  - The revision is pinned (`models.ts:26-29`, good).
  - The SHA-256 is declared but unused (`models.ts:30`); only the byte count is checked (`download.ts:52-58`).
  - Hash incrementally in a worker (a streaming SHA-256; `crypto.subtle` cannot stream 2.34 GB) and commit to the Cache API only on a match.
  - A failed check deletes the entry. "Delete model" is already provided.
- **Runtime supply chain (A2-S-03).**
  - Self-host the LiteRT WASM and loader (ship only the variant(s) we use), then remove both jsDelivr entries from `script-src` and `connect-src` (`netlify.toml:20`).
  - Add a CI check that the shipped files' hashes match the npm tarball of `@litert-lm/core@0.20.0`.
  - ORT is already self-hosted.
- **`'wasm-unsafe-eval'`.** Acceptable. It allows WebAssembly compilation only, not JS `eval`. Keep `script-src` otherwise `'self'`. Keep `https://*.hf.co` but try to narrow it to the exact redirect hosts after a real-browser test `[NEEDS VERIFICATION]`.
- **WebGPU and resources (LLM10).** These are the user's own GPU and memory. Concerns are a crash or hang (already handled by the engine-crash recovery) and storage quota. Keep consent before download, abort, max tokens (`maxNumTokens 8192`) and output caps. No server cost exists, so this is not a security DoS on us.
- **Prompt injection.** See §6. The model output never gets authority. Proposals are still validated server-side.

**PWA.**
- **Scope `/`.**
  - Precache only the hashed app shell.
  - `navigateFallbackDenylist` covers `/.netlify/`, `/version.json` and `/sw.js`.
  - **Never cache** functions, Supabase, GitHub, HF, jsDelivr, `ort-wasm*`, `version.json` or the external APIs (I agree with Viktor).
  - Never cache opaque or non-200 responses.
- **Stale code (A2-S-11).**
  - `registerType: 'prompt'` is right for unsaved forms.
  - For releases flagged `security: true` in `version.json`, force the update. The privileged console refuses to act while the client version is older than the server's minimum version.
  - Serve `sw.js`, `index.html` and `version.json` with `Cache-Control: no-cache`; today only `/assets/*` has headers (`netlify.toml:30`).
- **Kill switch.** Keep a prepared "self-destroying" SW (`skipWaiting` → delete caches → `registration.unregister()` → reload clients) ready to deploy. `Clear-Site-Data: "cache"` on a `/reset` path is a last resort. Never clear `"storage"` unasked: it wipes the user's local business data.
- **Token persistence and shared devices.**
  - supabase-js keeps the session in localStorage, which the installed PWA shares.
  - Provide visible sign-out with `scope: 'global'` on demotion or incident.
  - Show a "shared device? sign out" hint.
  - Short access-token lifetime (Supabase default `[NEEDS VERIFICATION]`).
  - Privileged actions need MFA step-up (SD-6).
- **Offline.** Privileged actions are disabled offline (a2-03 §4); there is no queued commit or merge.

## 9. Go/no-go security gate (all must pass; any open Critical/High = no-go)

1. **Secrets.** D-8 CI rules, including negative tests (`VITE_GITHUB_TOKEN` fails CI; an `sb_secret_` fixture fails the scan). The scan passes on the repo and `web/dist`; `grep dist` for `sb_secret_|github_pat_|ghp_` returns 0. Screenshot of the Netlify env-var table (scopes and contexts). A1 project has 0 env vars.
2. **AuthZ matrix** for every privileged function:
   - 401 with no or invalid token;
   - 403 for viewer, including forged `x-role`, body `role`, `user_id` or `status`;
   - 200 for `super_admin`;
   - 403 immediately after demotion;
   - 503 when secrets are absent (Deploy Preview);
   - wrong `Origin` rejected;
   - `aal1` rejected for approve/commit/merge if SD-6 is adopted.
3. **RLS (SQL tests):**
   - viewer and anon cannot insert or update `user_roles` (self-escalation);
   - viewer cannot read `agent_proposals` or `audit_events`;
   - UPDATE/DELETE on `audit_events` fails for every role;
   - `rowsecurity = true` on all public tables;
   - Supabase advisor has 0 errors.
4. **Auth flows:**
   - redirect `next` cases (cross-host, `//`, `javascript:`);
   - email confirmation required;
   - Google sign-in on production only;
   - sign-out clears the session.
5. **Pipeline abuse cases (Phase 7 exit):**
   - every Class C path;
   - traversal set (`docs/../CLAUDE.md`, `%2e%2e`, `\`, `//`, upper case, bidi, homoglyph);
   - non-`.md` extension in `knowledge/`;
   - more than 3 edits, more than 200 KB, empty or short search, 0 or 2 matches;
   - stale base gives STALE;
   - secret or forbidden wording in the result;
   - injection-heuristic hit;
   - approve twice or concurrent commit gives exactly one commit;
   - push after approval gives a merge refusal (SHA pin);
   - fork PR refused;
   - Claude Code PR touching Class C refused;
   - a check from a non-Actions source refused;
   - one recorded attempt to write `.github/workflows/x.yml` with the PAT on a test branch is rejected by GitHub.
6. **CI and rulesets.** `gh api` dump shows the agreed rules (pinned source, squash-only, `path-policy` if adopted, no bypass actors). A test PR that edits `ci.yml` is blocked or flagged.
7. **LLM:**
   - strict parser rejects prose, fenced and trailing text;
   - Qwen cannot propose;
   - answers render as text with no links or HTML;
   - an injection fixture in a knowledge file does not change validation outcomes;
   - FX exact-match check flags an invented rate.
8. **PWA (Playwright):**
   - after an authenticated session, Cache Storage holds no function, Supabase or GitHub responses;
   - `sw.js` is served `no-cache`;
   - update prompt works;
   - kill-switch SW rehearsed on a preview;
   - offline disables privileged actions.
9. **Headers on the live A2 URL.** CSP has exact `connect-src` origins (Supabase project, `api.frankfurter.dev`, `nagerholidays.com`, HF) and no jsDelivr if SD-5 is adopted. Zero CSP violations on every route. HSTS, COOP, CORP, `frame-ancestors 'none'`.
10. **Dependencies.**
    - `npm audit --omit=dev --audit-level=high` = 0;
    - lockfile `resolved` URLs only from registry.npmjs.org;
    - review of the new dependencies (`@supabase/supabase-js`, `vite-plugin-pwa`, any function deps);
    - Gemma hash verified.
11. **Audit.** Every propose, approve, reject, commit, merge and denied privileged call writes a row (uuid, action, proposal id, SHA, time). No email, token or secret in any row or function log.
12. **Emergency drill (§10).** Kill switch gives 503. PAT revoked means functions fail closed. Netlify rollback rehearsed on A2. A1 URL still serves `2eecc76`.
13. **Guardrails.** Banner present; forbidden-wording scan clean (compliance; Harald).

## 10. Emergency controls and rollback

Fastest first:

1. **Pipeline kill switch.** `update public.app_settings set value='false' where key='agent_pipeline_enabled'`. Functions read it on every call, so the effect is immediate and needs no redeploy. Second layer: `AGENT_PIPELINE_ENABLED` absent or false means 503 (env changes need a redeploy `[NEEDS VERIFICATION]`).
2. **Revoke the GitHub PAT** (GitHub → Settings → Developer settings → fine-grained tokens → Revoke). All commit and merge calls fail closed. Then remove `GITHUB_TOKEN` from Netlify.
3. **Demote or lock out a user.**
   - SQL `update user_roles set role='viewer'` takes effect on the next call (DB re-read).
   - Also sign out all their sessions or ban the user in Supabase Auth.
   - Disable sign-ups or the Google provider if bots are the problem.
4. **Rotate Supabase keys.** Create a new `sb_secret_`, update Netlify, redeploy, **delete** the old one. If tokens may be forged or stolen, rotate JWT signing keys (this signs everyone out). Then review `user_roles` and `audit_events` for tampering.
5. **Freeze merges on GitHub.** Temporarily add "Restrict updates" to "Protect Main" (as on the A1 ruleset), and close open `agent/*` PRs.
6. **Netlify rollback (A2).** Deploys → publish the last good deploy. Functions roll back with it (a2-04 `[VERIFIED]`). Lock auto-publishing, and stop builds if `main` itself is bad, until a revert PR is merged.
7. **Service worker.** Deploy the kill-switch SW, or force an update via `version.json` (`security: true`).
8. **A1 protection.**
   - Nothing to do in an A2 incident: the A1 project has no secrets and no builds, and its deploy is locked.
   - If A1 is ever affected, publish the recorded locked `2eecc76` deploy.
   - `release/assignment-1` and tag `v1.0-assignment-1` are protected (ruleset verified).
9. **Afterwards.**
   - Export `audit_events`.
   - Write a post-incident note in `docs/security/reviews/`.
   - Re-run the §9 gate before turning the pipeline back on.

---

## Decisions requiring owner approval

| # | Decision | My recommendation | Alternatives | Consequence |
|---|---|---|---|---|
| SD-1 | Risk classes and path policy | Classes A / A+ / B / C as in §5; Gemma limited to A/A+; Class C merged only by you on GitHub | (a) Viktor's narrow list only (no Class B: functional change only by manual merge); (b) broader app-mergeable code | Recommended: meaningful app changes become possible via Claude Code branches without giving the app power over CI, config or auth |
| SD-2 | Identity behind the GitHub credential | Keep the PAT on your account for A2 (D-7a) with function-enforced classes + SD-3 | (b) GitHub App: bot is the PR author, so CODEOWNERS and required review can be GitHub-enforced; app private key is a Functions secret; (c) machine-user PAT (fine-grained PAT access to a collaborator repo `[NEEDS VERIFICATION]`) | PAT: simplest, but GitHub cannot require a second review. App: strongest, about 1 to 2 hours more setup |
| SD-3 | Ruleset hardening | Pin `build` to GitHub Actions; squash-only; optional `path-policy` check via `pull_request_target` (no checkout), with a documented SEC-16 exception | Leave as is; or "Restrict updates" on `main` except via bypass | Closes A2-S-01 and -15 on the GitHub side |
| SD-4 | Claude Code permission deny rules in `.claude/settings.json` | Deny `gh pr merge*`, `gh api * -X PUT *merge*`, `git push * main*`, `git push --force*`, `Read(**/.env*)`, `Bash(netlify env:*)`, `Bash(gh auth token*)` | Rely on CLAUDE.md wording only | Changes agent configuration, so your explicit approval is needed. Closes A2-S-02 and -13 |
| SD-5 | LiteRT runtime hosting | Self-host and drop jsDelivr from the CSP before the A2 release | Keep the CDN and accept High residual risk with MFA step-up | Larger deploy (needed WASM variants only) vs a third-party script on an authenticated origin |
| SD-6 | MFA for `super_admin` | TOTP MFA; functions require `aal2` for approve/commit/merge | Password/Google only | A few seconds per session; stops stolen-token merges |
| SD-7 | Auth on Deploy Previews | Previews: viewer test account only; functions enforce the production `Origin`; `super_admin` never signs in on previews | No preview redirect URLs at all; or allow everything (rejected) | Keeps previews useful for UI review without exposing the admin session |
| SD-8 | Kill switch | DB flag + env default-deny + runbook in `docs/devops/runbook.md` (Owen) | Env flag only (needs redeploy) | Immediate stop without Netlify access |
| SD-9 | Model integrity | Verify `GEMMA_SHA256` incrementally before caching | Pinned revision + byte count only (today) | One-time hashing cost on first download |
| SD-10 | External-API caching | Ines's model: one validated app cache, SW network-only; proxy only if CORS fails, under the §7 constraints | Mateo's SW stale-while-revalidate | Removes a second, unvalidated cache |
| SD-11 | Sign-up | Open sign-up as viewer (D-10) + email confirmation + no audit writes for 401s; CAPTCHA optional | Invite-only | Limits bot noise |
| SD-12 | Accepted residual risks (to record in the A2 security review) | Accept A2-S-17 (chat gating is UI-only), A2-S-20 (single-person separation), editable local business data (ADR-0002), Supabase free-tier pause `[REPORTED]`, A2-S-18 (A1 still linked to `main`, compensated) | Mitigate further | Honest documentation for grading |

**Where I stand on Viktor's proposals:**
- **Agree:** requireRole flow; secrets scoping; strict parse; exact-once search; ≤ 200 KB; server re-validation at base SHA; serial commits; squash; `/version.json` polling; STALE handling; PAT without Workflows; fail closed on previews; SW never-cache list; shared `web/shared/agentPolicy.ts` (it must be Class C itself).
- **Disagree or extend:**
  - `knowledge/**` and `docs/**` are not "safe" (A+ class, extra denies);
  - path canonicalisation must be explicit;
  - SHA-pinned merge;
  - Claude Code route needs deny rules, not just the app denylist;
  - "preview sign-in" must exclude `super_admin`;
  - jsDelivr must go.

**Where I stand on Ines's proposals:**
- **Agree:** all core controls, the numberCheck gap, and Nager text sanitisation.
- **Extend:** bidi stripping, sanity bands, proxy constraints, `KNOWN_KEYS`/currency migration.
- **Side with Ines over Mateo** on SW caching for the API hosts.

---

## Report (handoff format)

**REPORT: Security Engineer interview (A2). Status: DONE**

**Summary.** Answered all 10 questions with a prioritised assessment: 0 Critical, 6 High, 8 Medium, 6 Low (20 findings), 12 owner decisions (SD-1…SD-12) and a 13-item go/no-go gate. I verified the live GitHub rulesets (GET only), ran the secret scan (pass) and the knowledge examples (28/28 pass), and showed with an in-memory Node test that the example allowlist accepts traversal paths.

**Files created or changed.** None. No repository files were modified and no agent memory was written.

**Decisions made.** None. Everything above is `[PROPOSAL]` except the cited D-/Q- decisions.

**Assumptions:**
- `pull_request` workflows run the PR's version of the workflow `[INDUSTRY PRACTICE / NEEDS VERIFICATION]`.
- Authors cannot approve their own PRs `[NEEDS VERIFICATION]`.
- Merging workflow changes needs Workflows permission `[NEEDS VERIFICATION]`.
- `revoke … from service_role` is effective on Supabase `[NEEDS VERIFICATION]`.

**Open questions:**
- Arjun: can the LiteRT loader be pointed at a self-hosted WASM base, and which variants are needed? Can hashing in a worker be done at acceptable speed?
- Sienna: exact `aal` claim handling for MFA step-up; whether the `service_role` revoke holds.
- Owen: whether Netlify Functions see Builds-scoped vars; whether env changes need a redeploy; `no-cache` headers for `sw.js` and `version.json`.
- Ines: add the GitHub Actions `pull_request` workflow-source citation, merge-time Workflows permission and the merge `sha` parameter to a2-05. docs.github.com must be allowed in the session network settings to verify.
- Viktor: accept the A/A+/B/C classes and the extra denies in `agentPolicy.ts`.
- Mateo: drop SWR for the API hosts.

**Next steps:**
1. Owner decides SD-1…SD-12.
2. I fold the outcome into `docs/security/threat-model.md` (A2 revision) and the ADR-0009/0012 reviews.
3. The D-8 CI PR includes the §3 rules and negative tests.

**Knowledge to file (Pip):**
- The risk-class table (§5).
- The gate list (§9) as a candidate `knowledge/security-reviewer/` checklist, once approved.
- Fix to Arjun's example 01 allowlist regex (A2-S-06), routed to Arjun; I did not edit it.
