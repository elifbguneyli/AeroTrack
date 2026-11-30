# Zara — agent memory

- 2026-11-30 T14: final v1 review in `docs/security-review.md` (brief placed it at docs/ root, not docs/security/reviews/). Decision: APPROVED, 0 Critical/High; S-01 Medium (no ErrorBoundary, SEC-06) open.
- Technique: run adversarial Vitest checks without editing app code by putting a config + tests in the scratchpad and importing `web/src` by absolute path (`npx vitest run --config <scratch>/x.config.mjs` from `web/`); alias react/react-dom/@testing-library/react to `web/node_modules` for jsdom render tests.
- Gotcha: `JSON.stringify(Infinity)` emits `null`; inject `1e309` into the raw string to test non-finite numbers.
- `aircraftRef` is pattern-validated (XX-SYN) — hostile values there are dropped on load, use `notes` for XSS payloads.
- ESLint config does not enable no-eval/no-console/dangerouslySetInnerHTML ban (S-02); greps are the only guard.
