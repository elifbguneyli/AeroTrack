# ADR-0007: Preserve Assignment 1 and deploy Assignment 2 through pull requests

Status: Accepted (D-1, D-5, D-11, Q-4 approved by the owner 2026-12-12) · Amendment A (two Netlify sites): **Accepted (D-12, owner, 2026-12-12)** · Deciders: owner; Owen, Maya, Zara

## Context
Assignment 1 is live at https://aerotrack-mro.netlify.app and has been updated from `main` (owner). From this
session the deployment wiring could not be inspected: GitHub shows no Netlify deployment records or commit statuses,
`main` is unprotected, and the site is not reachable from the sandbox (research 04 §2).

## Decision
1. Git: branch `release/assignment-1` at `2eecc76` (pushed 2026-12-12); annotated tag `v1.0-assignment-1` at the same
   commit (created locally; the owner publishes it on GitHub because this session's git proxy refused tag pushes).
2. Netlify: before the first A2 merge into `main`, the owner locks the currently published deploy ("stop auto
   publishing") and records its permanent deploy URL; optionally enables a branch deploy for `release/assignment-1`.
3. A2 changes reach `main` only through pull requests with required CI, explicit `super_admin` approval for
   agent-originated changes, and controlled merge (D-5). A2 is published to production only after the Phase 9 gate.
4. Rollback = publish the A1 deploy in Netlify.
5. Secrets live only in Netlify (Functions scope, production context) and the Supabase dashboard (D-7, D-8).

## Consequences
The A1 URL stays stable during A2 development. Two owner actions are required (tag on GitHub, deploy lock), listed
in the roadmap Phase 0 gate. Nothing in this ADR changes the production deployment by itself.

## Q-4 (approved 2026-12-12)
The Assignment 1 production deployment is protected **before the first Assignment 2 merge into `main`**. Until then
`main` is unchanged, so the live site cannot receive A2 code.

## Amendment A — Two Netlify sites (accepted 2026-12-12, D-12)

**Decision:** Option 2. `aerotrack-mro.netlify.app` stays on Assignment 1 with production branch
`release/assignment-1` (published deploy locked, Deploy Previews off, no A2 variables). Assignment 2 gets a new
project, preferably `aerotrack-v2` (→ `aerotrack-v2.netlify.app`, fallbacks `aerotrack-v2-mro`, `aerotrack-mro-v2`),
production branch `main`. All A2 credentials exist only on the A2 project and in Supabase. The owner configures
Netlify and GitHub manually: [docs/devops/netlify-two-site-setup.md](../devops/netlify-two-site-setup.md).
The AI team changes neither site.

### Evaluation (as presented to the owner)

**Question (owner, Q-4):** would a second Netlify site give better isolation while keeping the original submission
URL https://aerotrack-mro.netlify.app for Assignment 1?

| Criterion | Option 1: one site (lock A1 deploy; A2 via Deploy Previews, then publish) | Option 2: **second site for A2**; A1 site pinned to `release/assignment-1` | Option 3: second site; A1 site only locked (still linked to `main`) |
|---|---|---|---|
| A1 URL keeps showing A1 | Only while the lock holds; the final A2 publish **replaces** A1 at that URL | **Yes, permanently** — its production branch never receives A2 commits | Yes while locked; one "unlock" or "publish" click shows A2 |
| A2 has its own working URL with auto-redeploy on merge (R13) | Only after unlocking, which ends A1 at that URL | **Yes** — A2 site's production branch is `main`; every approved merge redeploys | Yes |
| Secret isolation (Supabase secret key, GitHub token) | Secrets on the same site as the A1 submission | **Secrets exist only on the A2 site**; the A1 site never has them | Secrets only on the A2 site |
| Blast radius of an agent-originated bad merge | The submission URL is exposed once unlocked | **A2 site only**; rollback there does not touch A1 | A2 site only |
| Google OAuth / Supabase redirect URLs | Must cover the A1 domain | Only the A2 domain (plus `localhost`) | Only the A2 domain |
| Owner effort | Lowest | One new site linked to the same repo (base dir `web`), env vars set there; on the A1 site change the production branch to `release/assignment-1` (or lock it) | New site; lock only |
| Cost / plan limits | No change | A second site's builds consume the same account's build allowance `[NEEDS VERIFICATION]` against the owner's current Netlify plan | Same as option 2 |

**Recommendation: Option 2.** It is the only option where the Assignment 1 submission URL stays on Assignment 1
regardless of later clicks, A2 still gets a working URL with automatic redeploys after approved merges, and the
A2 credentials never touch the A1 site. Option 3 is acceptable if the owner prefers not to change the A1 site's
branch setting. All steps are **owner actions in the Netlify dashboard**; the AI team does not change either site.

**Owner steps if Option 2 is approved (in this order):**
1. Confirm in the A1 site (Site configuration → Build & deploy → Continuous deployment) which repository and branch it
   builds, and record the currently published deploy ID.
2. Lock the published A1 deploy, then change the A1 site's production branch to `release/assignment-1` (the branch
   contains exactly that deploy's code, `2eecc76`).
3. Create a new site from the same GitHub repository: base directory `web` (taken from `netlify.toml`), production
   branch `main`; choose a site name for A2 and record its URL in the roadmap.
4. Set A2 environment variables only on the new site (public values in Builds scope; secrets in Functions scope,
   production context) when Phase 4/7 need them — not before.
5. Add the A2 site URL to Supabase Auth redirect URLs and the Google OAuth client in Phase 4.

