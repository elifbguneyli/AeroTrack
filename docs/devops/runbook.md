# Runbook - build, deploy, rollback

Owner: Owen (DevOps). AeroTrack is an educational prototype, synthetic data only. This runbook describes steps;
deployment happens only when the user explicitly requests it. Security header rationale: `docs/security/threat-model.md` section 4.

## 1. Build and verify locally
Prerequisites: Node 22 (`node -v` shows v22.12 or later), npm.
```
cd web
npm ci
npm run check        # lint + typecheck + test + build
```
Expected: all steps exit 0, `web/dist/` created. Rollback: none needed (local only).

## 2. Preview the production build
```
cd web && npm run build && npm run preview
```
Expected: Vite prints a localhost URL; open it. Check deep links (e.g. `/procurement`) and the browser console for CSP
violations. Note: `vite preview` does not apply `netlify.toml` headers; check headers after deploy.

## 3. Deploy (only on the user's request)
Settings come from `netlify.toml` (base `web`, command `npm run build`, publish `dist`, `NODE_VERSION=22`). No environment variables.
- **UI:** Netlify > Add new site > Import from GitHub > repo `elifbguneyli/AeroTrack`, branch `main` > Deploy.
- **CLI:** `npm i -g netlify-cli`, `netlify login`, `netlify init` (or `netlify deploy --build` for a draft URL), then `netlify deploy --build --prod`.
Prerequisite: CI green on `main`. Expected: deploy log ends "Site is live".

## 4. Post-deploy checks
1. Open a deep link directly and refresh: app loads (no 404).
2. `curl -sI <site-url>` shows CSP, COOP, CORP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy.
3. Browser console: no CSP violations on every route; disclaimer banner visible.
4. Toggle theme and reload: persists, no flash. Edit data, reload: persists. Settings > reset restores seed data.

## 5. Rollback
Netlify UI > Site > Deploys > select the last good deploy > "Publish deploy". Expected: production serves that build
immediately. Use "Stop auto publishing" to freeze while investigating. For a bad commit, also `git revert` it via PR.
CLI alternative: `netlify deploy --prod --dir=web/dist` from a known-good checkout.

## 6. Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Build fails on syntax/engine error | Wrong Node | Confirm `NODE_VERSION = "22"` in `netlify.toml`; locally `node -v` >= 22.12 |
| 404 on refresh of a deep link | SPA redirect missing | Ensure `[[redirects]] from "/*" to "/index.html" status 200` is in `netlify.toml` and the file is at repo root |
| Blank page, console "Refused to ..." | CSP violation | Read the directive in the message; the app must not load remote scripts, fonts or fetch other origins; inline `<script>` is not allowed (theme init is `public/theme-init.js`). Do not loosen CSP without Zara's review |
| Stale assets after deploy | Immutable cache on `/assets/*` | Hashed filenames change per build; hard reload; check `index.html` is not cached long |
| CI secret scan fails | Pattern hit | Remove the value, rotate if real, rerun `./scripts/secret-scan.sh` |
| `npm audit` fails | High/critical production dependency | Report to Viktor/Zara; do not suppress |
