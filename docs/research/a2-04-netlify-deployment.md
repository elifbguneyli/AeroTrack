# A2 Research 04 — Netlify deployment, functions, secrets and the Assignment 1 preservation strategy

Status: Research + strategy · Retrieved: 2026-12-12 · Owner: Owen (Netlify engineer) · Reviewers: Zara, Maya
Decision context: D-1, D-5, D-7, D-11. Live site: https://aerotrack-mro.netlify.app (owner-confirmed).

## 1. Official facts
| Topic | Finding | Source |
|---|---|---|
| Functions | Files in `netlify/functions/` (relative to the base directory unless configured); default export `(req: Request, context: Context) => Response`; optional `config.path` | https://docs.netlify.com/build/functions/get-started/ `[VERIFIED]` |
| Functions and deploys | Functions are built and deployed with the site, so they get Deploy Previews and instant rollbacks; a production change does not alter a branch deploy | https://docs.netlify.com/build/functions/overview/ `[VERIFIED]` |
| Env var scopes | Scopes: Builds, Functions, Runtime, Post processing. **Functions** scope is for "sensitive values for your functions … such as API keys and tokens" | https://docs.netlify.com/build/environment-variables/overview/ `[VERIFIED]` |
| Per-context values | Values can differ per deploy context (production, deploy previews, branch deploys) | same `[VERIFIED]` |
| Secrets Controller | Secret values "must be set to explicit deploy contexts and scopes"; secret scanning of build output | https://docs.netlify.com/build/environment-variables/secrets-controller/ `[VERIFIED]` |
| Build visibility | A variable is only available to the build when its scope includes **Builds** | https://docs.netlify.com/build/configure-builds/environment-variables/ `[VERIFIED]` |
| Locked deploys | "Stop auto publishing": new deploys are built but **not published** to the main URL until you publish one | https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/ `[VERIFIED]` |
| Definitions | Production deploy = from the production branch; Published deploy = the one live on the main URL | https://docs.netlify.com/deploy/deploy-overview/ `[VERIFIED]` |
| Branch deploys / Deploy Previews | Configured in Project configuration → Developer settings → Continuous deployment → Branches and deploy contexts | https://docs.netlify.com/deploy/deploy-types/branch-deploys/, https://docs.netlify.com/deploy/deploy-types/deploy-previews/ `[VERIFIED]` |

## 2. What could be verified from this session (2026-12-12)
| Check | Result |
|---|---|
| GitHub deployments API for the repo | **Empty** — Netlify has not created GitHub deployment records |
| Commit statuses on `main` head `2eecc76` | **None** (state `pending`, 0 statuses); the only check is GitHub Actions `build` = success |
| Branch protection on `main` | **Not protected** |
| Live URL reachability / headers | Not reachable from this sandbox (network policy); scraping via an external service was refused |
| `netlify.toml` | base `web`, build `npm run build`, publish `dist`, SPA redirect, CSP and security headers |

**Interpretation `[ASSUMPTION]`:** no Netlify commit statuses or deployment events usually means either the site is
linked to GitHub without deploy notifications, or deploys were made with the Netlify CLI/drag-and-drop. The owner
reports the site "has previously received updates from main", which fits continuous deployment. **Owner must confirm
in the Netlify UI (checklist §4) before any deployment change.**

## 3. Safe deployment strategy for Assignment 2
1. **Freeze A1 in Git (done/partly done):** branch `release/assignment-1` at `2eecc76` pushed; annotated tag
   `v1.0-assignment-1` created locally — the tag push was refused by this session's git proxy (HTTP 403), so the owner
   creates it on GitHub (Releases → Draft a new release → tag `v1.0-assignment-1`, target `release/assignment-1`).
2. **Freeze A1 on Netlify before the first A2 merge to `main`:** in Deploys, open the current published deploy and
   use **Lock to stop auto publishing**. Production then stays on the A1 deploy even if `main` changes. Note its
   permanent deploy URL (`https://<deploy-id>--aerotrack-mro.netlify.app`) as A1 evidence.
3. **A1 permanent URL:** enable a branch deploy for `release/assignment-1` → `https://release-assignment-1--aerotrack-mro.netlify.app` `[NEEDS VERIFICATION]` of the exact subdomain form after enabling.
4. **A2 work:** feature branches → pull requests into `main`; Deploy Previews for each PR; GitHub Actions `check`
   required (branch protection on `main`, owner action).
5. **A2 go-live:** when A2 passes the Phase 9 gate, unlock auto publishing (or publish the chosen deploy). Rollback =
   publish the A1 deploy again (one click) — no Git revert needed.
6. **Secrets:** `SUPABASE_SECRET_KEY` and `GITHUB_TOKEN` with scope **Functions** only, production context
   only (deploy previews get no GitHub write token); public `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`
   with scope **Builds**.
7. **No build hooks** are needed (continuous deployment); none will be created.

## 4. Owner verification checklist (Netlify UI, read-only)
- [ ] Project configuration → Build & deploy → Continuous deployment: linked repository = `elifbguneyli/AeroTrack`? Production branch = `main`?
- [ ] Branches and deploy contexts: Branch deploys (none / all / selected)? Deploy Previews on?
- [ ] Deploys list: is auto publishing currently enabled? Which commit is published?
- [ ] Build settings match `netlify.toml` (base `web`, publish `dist`)?
- [ ] Environment variables: currently none expected.
- [ ] Netlify notifications → GitHub commit statuses enabled? (would explain the empty status list)
Record the answers in `docs/assignment-2-evidence.md` (Phase 0 gate).


## Update 2026-12-12 — D-12 approved
Two Netlify sites: A1 on `aerotrack-mro` (production branch `release/assignment-1`, locked), A2 on a new project
(preferably `aerotrack-v2`, production branch `main`). Owner runbook: [../devops/netlify-two-site-setup.md](../devops/netlify-two-site-setup.md).

## Update 2026-12-12 — configuration completed by the owner
A1: https://aerotrack-mro.netlify.app/ — builds stopped and published deploy locked; production branch could not be
changed in the new UI (still linked to `main`). A2: https://aerotrack-v2.netlify.app/ — production branch `main`,
Deploy Previews on. GitHub: release `v1.0-assignment-1` → `2eecc76`; rulesets "Protect Assignment 1" and "Protect
Main" (PR + `build` check) active — verified via `gh api`. Details: [ADR-0007](../decisions/ADR-0007-assignment-1-preservation-and-deployment.md).
