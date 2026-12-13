---
name: agent-change-pipeline
description: "AeroTrack Agent Console code-change pipeline: proposal JSON format, validation, path allow/denylist, deterministic diff, super_admin approval, GitHub branch and pull request, CI gate, controlled merge and Netlify redeploy, audit. Use when designing, building, testing or reviewing agent-proposed changes."
---
# Agent change pipeline

Research: `docs/research/a2-05-github-rest-api.md`, `docs/research/a2-07-local-ai-code-proposals.md`; ADR-0006.

1. **Propose** — Gemma 4 E2B (in browser) or a Claude Code subagent (branch `agent/*`). Format:
   `{summary, rationale, risk, edits:[{path, search, replace}]}`; ≤ 3 edits. The model never writes diffs.
2. **Validate** (browser, then server again) — allowlist (e.g. `docs/**`, `knowledge/**`, UI copy/content files, CSS
   tokens); denylist always wins (`.github/**`, `netlify.toml`, `package*.json`, `scripts/**`, `web/netlify/**`,
   auth/config code, `.env*`); each `search` occurs exactly once at the recorded base SHA; size limits; secret and
   guardrail-wording scan.
3. **Diff** — computed by code; rendered as text; failures shown, never auto-repaired.
4. **Approve** — `super_admin` only, checked on the server; decision + reviewer id stored.
5. **Commit** — function creates `agent/<proposal-id>`, writes files serially, opens a PR. Token lacks Workflows
   permission.
6. **Gate** — GitHub Actions `npm run check` + scans; Netlify Deploy Preview.
7. **Merge** — explicit `super_admin` action after green checks → Netlify redeploys `main` (if auto publishing is on).
8. **Audit** — every step appended to `audit_events`.
Ordinary users never see propose/approve/merge controls and the server rejects them anyway (D-10).
