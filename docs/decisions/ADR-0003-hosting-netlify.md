# ADR-0003: Hosting — Netlify static site with SPA redirect and security headers

Status: Proposed
Date: 2026-11-30   Deciders: Viktor (Software Architect); user requirement "Netlify-compatible"; Owen (DevOps) implements

## Context
The user requires Netlify compatibility, a root `netlify.toml` and README deployment instructions, but **no
deployment** in this iteration. The app is a client-only SPA in `web/` (ADR-0001) with no secrets (ADR-0002).

## Options considered
1. **Netlify, root `netlify.toml` with `base = "web"`**, build `npm run build`, publish `dist`, SPA redirect,
   headers in the same file.
2. Netlify with `web/public/_redirects` and `_headers` files — works, but splits configuration and the user asked
   for a root `netlify.toml`.
3. HashRouter (no redirect needed) — avoids server config but produces `/#/` URLs and weaker deep links.

## Decision
Option 1:
```toml
[build]
  base = "web"
  command = "npm run build"
  publish = "dist"
[build.environment]
  NODE_VERSION = "22"
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```
plus `[[headers]]` for `/*` (CSP `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';
frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`) and `/assets/*`
`Cache-Control: public, max-age=31536000, immutable`.

## Rationale
- One config file, versioned with the code; `publish` is relative to `base`.
- Non-forced redirect serves real files first, then falls back to `index.html` for client routes.
- Strict `script-src 'self'` is possible because the theme bootstrap is an external file (`/theme-init.js`) and
  Vite emits no inline scripts; `style-src 'unsafe-inline'` is accepted for React/Recharts style attributes.
- CI (GitHub Actions: lint, typecheck, test, build, audit) gates `main`; Netlify only builds what CI also builds.

## Consequences
- Positive: zero-secret deploy; deploy previews per branch possible later; instant rollback via Netlify deploys.
- Negative: unknown paths return HTTP 200 with the client-side 404 page; CSP must be updated if v2 adds Supabase
  (`connect-src` to the project URL, configured via environment, never hard-coded in docs).
- Follow-up: T17 writes `netlify.toml`, README "Deploy to Netlify" steps, and `.github/workflows/ci.yml`;
  QA verifies `npm run build && npm run preview` with deep-link refresh and checks headers after first deploy.

## Compliance/security notes
No environment variables or secrets are required for v1. Zara (T8/T14) reviews the CSP and header set;
High/Critical findings override this ADR.
