# Environments

Owner: Owen. AeroTrack is an educational prototype, synthetic data only. Rules: ADR-0007 (two sites), ADR-0009
(secrets, fail closed), `docs/architecture/version-json-contract.md`. Deployment only on the owner's request.

## Environments
| Environment | Where | Config | Data |
|---|---|---|---|
| Local | Node 22, `cd web && npm ci && npm run dev` | optional `web/.env.local` (git-ignored) | Synthetic seed in localStorage |
| CI | GitHub Actions `ci.yml`, read-only token, no repository secrets | none | Synthetic fixtures |
| Netlify Deploy Preview | A2 site `aerotrack-v2`, per PR | no secrets; demo mode unless the owner scopes public values to previews | Synthetic |
| Netlify production | A2 site, branch `main` | public values (Builds) + secrets (Functions) | Synthetic |
| Assignment 1 site | `aerotrack-mro`, builds stopped, deploy locked | **no variables** | Synthetic, frozen |

## Variable classes
| Class | Names | Netlify scope and context | Browser? |
|---|---|---|---|
| Public | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Builds, production context | Yes (bundle) |
| Sensitive | `SUPABASE_SECRET_KEY`, `GITHUB_TOKEN`, Google client secret (Supabase dashboard) | Functions, production context, marked secret | Never |
| Netlify-provided | `COMMIT_REF`, `CONTEXT` | set by Netlify at build | Build only |

- `.env.example` (repo root) holds the two public names with placeholders; secrets appear as commented names only.
- Demo mode: `web/src/config/publicConfig.ts` returns `authEnabled:false` when either public value is absent or a
  placeholder. The app then runs exactly as v1 (no sign-in, no function calls).
- CI fails on any other `VITE_` name (`scripts/check-vite-env.sh`) and on secret shapes
  (`scripts/secret-scan.sh`, proved by `scripts/secret-scan-selftest.sh`).
- The owner sets every value in Netlify. The AI team never creates, requests or handles credentials.

## Build outputs
- `npm run build` runs `tsc`, `vite build`, then `web/scripts/write-version-json.mjs`, which writes `dist/version.json`.
- The commit is `COMMIT_REF` (40 hex), else `git rev-parse HEAD`, else `"local"`. The same value is the bundle
  constant `__APP_COMMIT__`. A production build with `"local"` fails.
- The build also fails if `VITE_SUPABASE_PUBLISHABLE_KEY` lacks the `sb_publishable_` prefix or `dist/` holds a
  secret-shaped string; `publicConfig` treats such a key as demo mode.
- `web/release-flags.json` (`security`, `minClientCommit`) is validated strictly; an invalid file fails the build.
- `netlify.toml` serves `/`, `/sw.js`, `/sw-kill.js`, `/sw-offline-fallback.js`, `/index.html`, `/version.json`,
  `/manifest.webmanifest` (also `application/manifest+json`) and `/offline.html` with `Cache-Control: no-cache`; `/assets/*` stay immutable.

## Open items [NEEDS VERIFICATION]
- Actions are pinned by full SHA (v4.4.0, verified by Zara); CI fails on any unpinned `uses:`.
- Netlify `COMMIT_REF` and `CONTEXT` values and the scope behaviour: confirm on the first A2 deploy log.
- Confirm in the Netlify UI that the A1 project still has 0 variables (A2-S-18).
