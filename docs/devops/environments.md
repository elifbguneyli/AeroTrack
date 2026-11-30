# Environments

AeroTrack v1 is a static single-page app (Vite + React). There is no backend, database or secret. All data is
synthetic and lives in the user's browser (localStorage). No environment variables are used or needed; do not add
`VITE_*` variables (they are inlined into the public bundle; CI fails on them, SEC-14).

| Environment | Where | How it runs | Config | Data |
|---|---|---|---|---|
| Local | Developer machine, Node 22 | `cd web && npm ci && npm run dev` (localhost only, SEC-17) | none | Synthetic seed in browser localStorage |
| CI | GitHub Actions (`.github/workflows/ci.yml`) on push/PR to `main` | `npm ci`, lint, typecheck, test, build, `npm audit --omit=dev --audit-level=high`, inline-script check, secret scan; token `contents: read` | none, no secrets | Synthetic fixtures only |
| Netlify preview | Netlify deploy previews / draft deploys (`netlify deploy --build`) | Build from `netlify.toml` | none | Synthetic seed; per-browser |
| Netlify production | Netlify site from branch `main` (`netlify deploy --build --prod`) | Same build, `web/dist` published | none | Synthetic seed; per-browser |

Notes
- Build settings (base `web`, publish `dist`, Node 22) and security headers are in `/netlify.toml`.
- Each deployed origin has its own localStorage; data never leaves the browser.
- Every environment shows the disclaimer banner: "Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use."
- Deployments occur only on the user's explicit request.
