# Runbook — Two Netlify sites: Assignment 1 preserved, Assignment 2 isolated

Status: **Approved (D-12) and configured by the owner on 2026-12-12** — see "As configured" below for the one deviation.
Originally: to be configured manually by the owner. The AI team does not change
Netlify or GitHub settings. Decision record: [ADR-0007 Amendment A](../decisions/ADR-0007-assignment-1-preservation-and-deployment.md).
Owner of this runbook: Owen (Netlify Engineer). Sources: [a2-04](../research/a2-04-netlify-deployment.md) (Netlify docs,
retrieved 2026-12-12). Netlify now calls sites "projects" in its UI; menu names below follow the current docs and
may differ slightly in your dashboard `[NEEDS VERIFICATION]` on screen.

## As configured (2026-12-12)

| Item | State (2026-12-12) | Verified by |
|---|---|---|
| Release / tag | GitHub release "AeroTrack V1 – Assignment 1", tag `v1.0-assignment-1` → `2eecc76` (target `release/assignment-1`), published 2026-12-12 | `gh api` (tag ref + release) `[VERIFIED]` |
| Ruleset "Protect Assignment 1" | Active on `refs/heads/release/assignment-1`: restrict deletions, block force pushes, restrict updates | `gh api` rulesets `[VERIFIED]` |
| Ruleset "Protect Main" | Active on the default branch: restrict deletions, block force pushes, pull request required, required status check `build` | `gh api` rulesets `[VERIFIED]` |
| A1 site `aerotrack-mro` | https://aerotrack-mro.netlify.app/ — published deploy locked (auto publishing **disabled**), builds **disabled** (stopped). Production branch could **not** be changed to `release/assignment-1` in the current Netlify UI, so the site is still linked to `main` | Owner report `[REPORTED]` (Netlify not reachable from the sandbox) |
| A2 site `aerotrack-v2` | https://aerotrack-v2.netlify.app/ — separate Netlify project, production branch `main`, Deploy Previews for pull requests **enabled** | Owner report `[REPORTED]` |

**Difference from the target state below:** step 2.3 (A1 production branch → `release/assignment-1`) could not be done in
the current Netlify UI. Instead, **builds are stopped** on the A1 project and its published deploy is **locked**.
Effect: merges into `main` do not build or publish on aerotrack-mro.netlify.app. Keep both switches off; never add
environment variables to the A1 project. Deploy Previews on the A1 project are irrelevant while builds are stopped.

## Target state (as planned)

| | Assignment 1 site | Assignment 2 site |
|---|---|---|
| Netlify project | `aerotrack-mro` (existing) | `aerotrack-v2` (new; fallback names below) |
| URL | https://aerotrack-mro.netlify.app (unchanged, submission URL) | https://aerotrack-v2.netlify.app |
| Repository | `elifbguneyli/AeroTrack` | `elifbguneyli/AeroTrack` |
| Production branch | **`release/assignment-1`** (commit `2eecc76`) | **`main`** (approved merges redeploy automatically, D-5) |
| Base dir / build / publish | from `netlify.toml`: `web` / `npm run build` / `dist` | same |
| Deploy Previews (PRs) | **Off** | **On** |
| Branch deploys | **Off** | Off (or only selected branches) |
| Environment variables | **None for A2 — never add Supabase or GitHub values here** | Public values (Builds scope) + secrets (Functions scope, production context) — added in Phases 4 and 7 only |
| Published deploy | Locked ("stop auto publishing") | Auto publishing on |

Today `main` = `release/assignment-1` = `2eecc76`, so both sites first show the same Assignment 1 app. They diverge
only when the first Assignment 2 pull request is merged into `main`.

## Part 1 — GitHub (do first)

**1.1 Tag Assignment 1** (this session's proxy could not push tags)
1. Repository → **Releases** → **Draft a new release**.
2. **Choose a tag** → type `v1.0-assignment-1` → **Create new tag: v1.0-assignment-1 on publish**.
3. **Target:** `release/assignment-1` (its head is `2eecc76`).
4. Title `AeroTrack v1.0 — Assignment 1`; description: link `docs/test-report.md` and `docs/security-review.md`,
   and the URL https://aerotrack-mro.netlify.app. **Publish release.**

**1.2 Protect `release/assignment-1`** — Settings → **Rules** → **Rulesets** → **New ruleset** → **New branch ruleset**
- Name `protect-assignment-1`; Enforcement status **Active**; Target branches → **Add target** → **Include by
  pattern** → `release/assignment-1`.
- Rules: **Restrict deletions**, **Block force pushes**, **Restrict updates** (nobody pushes to it; add yourself to
  the bypass list only if you want an emergency route). **Create**.

**1.3 Protect `main`** — new branch ruleset `protect-main`, Active, target **Include default branch**:
- **Restrict deletions**, **Block force pushes**.
- **Require a pull request before merging** (required approvals: 0 for a single-person project, or 1 if a second
  account reviews).
- **Require status checks to pass** → add check **`build`** (the GitHub Actions job in `.github/workflows/ci.yml`;
  it appears in the search after it has run once, e.g. on the first PR).
- **Create**. Agents and sessions keep pushing only to `claude/*` branches; merges happen through PRs.

## Part 2 — Assignment 1 site `aerotrack-mro` (preserve)

Do these steps in order; none of them changes what the URL serves.

2.1 **Record the current state** (screenshot for evidence): Project configuration → Build & deploy →
Continuous deployment → Repository and Production branch. **Deploys** tab → open the deploy marked **Published** →
note its deploy ID, its commit (should be `2eecc76`) and its permanent URL `https://<deploy-id>--aerotrack-mro.netlify.app`.
If the published commit is not `2eecc76`, stop and tell the team before continuing.

2.2 **Lock it:** on that published deploy click **Lock to stop auto publishing**. From now on, new builds are created
but not published.

2.3 **Change the production branch:** Project configuration → Build & deploy → Continuous deployment →
**Branches and deploy contexts** → **Configure** →
- Production branch: `release/assignment-1`
- Branch deploys: **Deploy only the production branch**
- Deploy Previews: **Don't deploy pull requests** (otherwise every A2 pull request would also build on the A1 site)
- **Save**.

2.4 **Environment variables:** Project configuration → Environment variables → confirm there are **no** Supabase,
Google or GitHub values. Never add any. Leave this site without functions secrets permanently.

2.5 *(Optional check)* **Deploys** → **Trigger deploy** → **Deploy project**: it builds `release/assignment-1`; because
the site is locked it is not published. Its preview should look identical to the live site. You can keep the lock
permanently (safest) — the URL stays on the deploy from 2.1.

**Rollback for A1:** Deploys → the recorded deploy → **Publish deploy** (and keep it locked).

## Part 3 — Assignment 2 site `aerotrack-v2` (create)

3.1 Netlify → **Add new project** → **Import an existing project** → **GitHub** → authorise if asked → choose
`elifbguneyli/AeroTrack`. If the repository is not listed, use **Configure the Netlify app on GitHub** and grant it
this repository.

3.2 Settings on the import screen:
- **Project name:** `aerotrack-v2`. If Netlify says the name is taken, use `aerotrack-v2-mro`, then
  `aerotrack-mro-v2` (names are global across Netlify; availability could not be checked from this sandbox).
- **Branch to deploy:** `main`
- **Base directory:** `web` · **Build command:** `npm run build` · **Publish directory:** `web/dist` (Netlify shows
  it relative to the repo; it is the `dist` in `netlify.toml`). The values in `netlify.toml` take precedence.
- **Functions directory:** leave the default (`netlify/functions` under the base directory; added in Phase 4).
- **No environment variables yet.** **Deploy.**

3.3 After the first deploy: Project configuration → Build & deploy → Continuous deployment → **Branches and deploy
contexts**: Production branch `main`; Branch deploys **only the production branch**; Deploy Previews **Any pull
request against your production branch**. (Deploy Previews show each A2 change before merge.)

3.4 Check https://aerotrack-v2.netlify.app loads (it shows the Assignment 1 app until the first A2 merge) and that
the response headers include the CSP from `netlify.toml`. Record the URL in `docs/assignment-2-roadmap.md` (§0) —
tell the team and it will be filed.

3.5 **Credentials — later, A2 site only** (Phase 4 and 7, not now). Project configuration → Environment variables →
**Add a variable**:

| Variable | Kind | Scopes | Deploy contexts | "Contains secret values" |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Public | Builds | All | No |
| `VITE_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) | Public | Builds | All | No |
| `SUPABASE_SECRET_KEY` (`sb_secret_…`) | **Secret** | **Functions** only | **Production** only | **Yes** |
| `GITHUB_TOKEN` (fine-grained, this repo only, expiring; D-7) | **Secret** | **Functions** only | **Production** only | **Yes** |

The Google OAuth client secret goes **only** into Supabase → Authentication → Providers → Google, never into Netlify.
In Supabase → Authentication → URL Configuration, set Site URL `https://aerotrack-v2.netlify.app` and add redirect
URLs for that domain (plus `http://localhost:5173`); **do not** add `aerotrack-mro.netlify.app`. Deploy Previews get
no GitHub write token because the secret is production-only.

## Part 4 — Evidence to capture (for the submission)
1. GitHub release `v1.0-assignment-1` and the two rulesets.
2. A1 site: published deploy locked, production branch `release/assignment-1`, previews off, no env vars.
3. A2 site: project name/URL, production branch `main`, Deploy Previews on.
4. Both URLs open in a browser.

## What the AI team will and will not do
- Will: keep working on `claude/*` branches, open pull requests into `main` only when you ask, keep CI green, file
  your screenshots and URLs.
- Will not: change Netlify or GitHub settings, create or request credentials, merge into `main`, or touch the A1 site.
