# Sienna — agent memory

- 2026-12-13 WP-3: owner reduced scope to an educational MVP. service_role may write user_roles (no writer-guard
  trigger); profiles client read-only; MFA UI deferred (server `requireRole(..., { aal2: true })` exists).
- Functions: plain ESM in `web/netlify/functions/`; shared guard `_shared/auth.mjs` (no entry file, so Netlify does
  not deploy it as a function). Tests live in `web/netlify/tests/` (never inside the functions dir: a `*.test.*`
  file there would deploy as a function). Netlify v2 passes (req, context): never treat the 2nd arg as deps.
- Secret-scan gotchas: its CI pattern flags `password|token|secret: '<8+ chars>'` literals, including test values and
  map keys like `'/auth/reset-password': '...'`. The scan only covers git-tracked files + dist, so scan new untracked
  files with `bash scripts/secret-scan.sh --dir <copy>`. `check-vite-env.sh` flags a bare `VITE_` in comments.
- jsx-a11y flags a `role` prop on custom components: the guard prop is `minRole`.
- 2026-12-13 Zara WP-3 review: recovery must use `exchangeCodeForSession` `data.redirectType === 'recovery'` (not a
  sessionStorage flag; email links open new tabs). MFA: Account-page TOTP enrol (cancel = unenroll), removal only at
  aal2, step-up via `useStepUp()` in web/src/auth (prompt first when aal != aal2, retry once on 403 aal2_required).
- Secret-scan CI pattern also catches `secret: '<8+ chars>'` in test fixtures (keep synthetic values < 8 chars).
