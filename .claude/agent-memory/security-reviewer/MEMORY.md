# Zara — agent memory

- 2026-11-30 T14: final v1 review in `docs/security-review.md` (brief placed it at docs/ root, not docs/security/reviews/). Decision: APPROVED, 0 Critical/High; S-01 Medium (no ErrorBoundary, SEC-06) open.
- Technique: run adversarial Vitest checks without editing app code by putting a config + tests in the scratchpad and importing `web/src` by absolute path (`npx vitest run --config <scratch>/x.config.mjs` from `web/`); alias react/react-dom/@testing-library/react to `web/node_modules` for jsdom render tests.
- Gotcha: `JSON.stringify(Infinity)` emits `null`; inject `1e309` into the raw string to test non-finite numbers.
- `aircraftRef` is pattern-validated (XX-SYN) — hostile values there are dropped on load, use `notes` for XSS payloads.
- ESLint config does not enable no-eval/no-console/dangerouslySetInnerHTML ban (S-02); greps are the only guard.
- 2026-12-03 T19: local AI re-review appended as §9 of `docs/security-review.md` (S-10..S-17). APPROVED, 0 Critical/High; S-10 Medium = runtime JS/WASM from jsDelivr without SRI (LiteRT injects a <script>; ORT imported in worker). Self-host fix: ORT wasm already emitted in dist/assets.
- Gotcha: e2e result files can report "pass" after an aborted run (vacuous privacy/CSP checks); check request counts before citing.
- AI console route is `/ai-experts`; model-generated agent drafts flow into a copied `claude --agent meta-agent` command (shell-quoted).
- 2026-12-13 WP-3 (Sienna auth): `docs/reviews/a2/WP3-security-reviewer.md` APPROVED WITH CHANGES, 0 Critical/High. Medium: reset flow used a sessionStorage tab flag; auth-js 2.120 `exchangeCodeForSession` returns `data.redirectType === 'recovery'`, so use that. Accepted CSP `*.supabase.co` for the reduced MVP. Listed the minimal MFA set M1–M5 (enrol, step-up, server `requireRole(..., {aal2:true})`, unenrol only at aal2, owner checklist).
- Owner reduced scope (2026-12-13): report only real defects. Essentials = server-side authz, secrets, RLS deny-by-default, safe redirects.
