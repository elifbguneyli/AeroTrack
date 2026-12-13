# Deploy Assignment 2 - owner steps in order (aerotrack-v2 only)

Owner-only. The AI team never creates, sees or handles credential values; placeholders only below.
Assignment 1 (`aerotrack-mro`) is never touched: locked deploy, builds stopped (ADR-0007, `netlify-two-site-setup.md`).
Dashboard labels marked [NEEDS VERIFICATION] may differ; the intent is what matters. Rollback and kill switch: `runbook.md`.

## P-A - auth (Supabase, Google, Netlify variables, MFA)
1. Do the quick checklist in `owner-setup-supabase-google.md` (items 1-8): Supabase project, email and Google sign-in,
   URLs, migration 0001, Production variables, `super_admin` bootstrap, TOTP MFA. Not repeated here.

## P-B - agent pipeline (do after P-A is verified, before the first production deploy)
2. Supabase SQL Editor: paste all of `supabase/migrations/0002_agent_proposals.sql`, Run. Expect "Success". Then run
   `select tablename, rowsecurity from pg_tables where schemaname = 'public';` - every row `true`.
3. GitHub > Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate [NEEDS VERIFICATION]:
   - Repository access: **Only select repositories** = this repo only.
   - Permissions: Contents **Read and write**, Pull requests **Read and write**, Metadata **Read**.
     **No** Workflows, **no** Administration, nothing else.
   - Expiration: set one (short, e.g. 30 days). Copy the token once; paste it only into Netlify (step 4).
4. Netlify > aerotrack-v2 > Site configuration > Environment variables [NEEDS VERIFICATION]. Add for the
   **Production** context only, scope **Functions** only:

   | Key | Value | Secret? |
   |---|---|---|
   | `GITHUB_TOKEN` | the token from step 3 | **Yes** |
   | `GITHUB_REPO` | `<owner>/<repo>` | No |
   | `AGENT_PIPELINE_ENABLED` | `true` | No |

   Never give these Builds scope and never use a `VITE_` prefix.
5. Supabase SQL Editor: `update public.app_settings set value = 'true'::jsonb where key = 'agent_pipeline_enabled';`
   (the row exists from migration 0001, default `false`; run it in the SQL Editor, functions cannot write it). Exact match: anything other than jsonb `true` disables the pipeline.
6. GitHub > Settings > Rules > Rulesets > New branch ruleset [NEEDS VERIFICATION]: target `main`, enforcement Active.
   - Require a pull request before merging.
   - Require status checks: `build` and `path-policy`, **on the latest commit** ("require branches to be up to date"
     or the equivalent). A check name only appears in the picker after it has run once; open a throwaway PR from a
     branch, let both checks run, then add them.
   - Block force pushes. Restrict deletions.
   - **Bypass list: empty.**
7. Netlify > aerotrack-v2 > Site configuration > Build & deploy [NEEDS VERIFICATION]:
   production branch `main`; auto publishing **on**; Deploy Previews **on** (Any pull request against `main`);
   fork pull requests: **require approval** before a preview builds.
8. Confirm `aerotrack-mro` is still locked and builds stopped (look only; change nothing).

## P-C - first production deploy (explicit owner approval)
9. Review the A2 branch pull request (`claude/laughing-ritchie-ji78ff` into `main`): diff, `build` and `path-policy` green,
   Deploy Preview opens. Optionally run the demo (step 15) on the preview with sign-in only if its URL is in the
   Supabase redirect list.
10. Say explicitly "merge to main". Merge the PR yourself on GitHub. This is the first production deploy of A2.
    Nothing is merged or deployed by an agent.
11. Wait for the Netlify production deploy to finish [NEEDS VERIFICATION: Deploys list shows Published].
    `curl -s https://aerotrack-v2.netlify.app/version.json` shows the merged commit.
12. Post-deploy: sign in, banner visible, `/how-it-works` loads, response headers show CSP and HSTS
    (`curl -sI https://aerotrack-v2.netlify.app`).
13. Logged out, `curl -s -o /dev/null -w "%{http_code}\n" https://aerotrack-v2.netlify.app/.netlify/functions/proposals`
    returns `401`. With the flag removed it must never return a write result.
14. Run `bash scripts/secret-scan.sh`; confirm no token is in the repo or the Netlify deploy log.

## 15. Demo walkthrough (8 steps, synthetic data, `super_admin` signed in with MFA)
1. Open https://aerotrack-v2.netlify.app: disclaimer banner, Dashboard with synthetic data.
2. Sign in with email or Google; the top bar shows the account and role; sign out and in again.
3. Open How It Works: the page is the content the pipeline will change.
4. Open Procurement or Settings: currency and live exchange rates (Frankfurter) with a "retrieved at" label; go offline
   and reload to show the PWA offline page and cached shell.
5. Open AI Experts, tick consent, start the local model; ask one question (runs in the browser, no cloud AI).
6. Agent Console > Propose a change: target `web/src/content/how-it-works.json`; the model drafts a proposal, the server
   validates it and shows a text diff.
7. Approve (6-digit MFA code), Create PR, wait for `build` and `path-policy` to turn green, Merge.
8. Watch "Deployed" appear once `/version.json` shows the merge commit; reload How It Works to see the change.
   Then, if desired, trigger the kill switch (`runbook.md` section 7) and show `503 pipeline_disabled`.

## Rollback and kill switch
`runbook.md`: section 8 (publish the previous A2 deploy), section 7 (pipeline and service-worker kill switches),
section 9 (revoke the GitHub token). A1 is restored only from tag `v1.0-assignment-1`, never by editing `aerotrack-mro`.
