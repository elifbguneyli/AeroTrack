# WP1.7 security review (Zara) — D-8 CI and secret-scan changes, version.json writer, no-cache headers

Date: 2026-12-13 · Scope: uncommitted WP1.7 diff (Owen); `web/src/domain`, `web/src/data`, `web/shared` and `web/tsconfig.app.json` excluded.
Gate items: A2-S-07, A2-S-16 (`docs/security/a2-go-no-go-gate.md`), A2-S-11 (headers part); ADR-0009; `version-json-contract.md`.

**Verdict: CHANGES REQUIRED.** There are no Critical or High findings, so this does not block WP1.7 from continuing. A2-S-07 and A2-S-16 stay **Open** until changes 1 to 4 and 6 are made and re-verified.

## Runs (once each, on the working tree)
- `bash scripts/secret-scan.sh`: passed. It scans only `git ls-files`, so the new untracked files are first covered when CI runs on the commit.
- `bash scripts/secret-scan-selftest.sh`: 13/13 ok. `bash scripts/check-vite-env.sh`: passed.
- `git ls-remote`: `actions/checkout` and `actions/setup-node` `refs/tags/v4.4.0` match the pinned SHAs (verified).
- Probes in the scratchpad: `SECRET_SCAN_DIR=<empty dir>` gives exit 0, and `SECRET_SCAN_DIR=<missing dir>` also gives exit 0 (fail-open). An upper-case `*.SUPABASE.CO` host is not detected.

## Answers to the brief
- **Can `SECRET_SCAN_DIR` be abused?** Yes (Medium). Any earlier CI step that runs PR code (`npm ci` lifecycle scripts, tests, `build`, `knowledge-examples`) can append `SECRET_SCAN_DIR=/nonexistent` to `$GITHUB_ENV`. The later scan step then inherits the variable, scans nothing and passes. See change 1.
- **Is the exact-host rule interpreted correctly?** It is stricter than the gate wording. Only placeholder labels pass anywhere, and the real project host passes nowhere. That is correct for now because no project host is committed. WP1.9 (CSP `connect-src`) needs a single exact-host allowance limited to `netlify.toml`. The rule is case-sensitive (change 6).
- **Is the "local" commit fail-closed in production?** Yes, in the logic (`write-version-json.mjs:37`). If `CONTEXT` is missing, the build degrades to `dev`, and the console never confirms a non-`production` context, so that case is safe. The contract §6 test of the fail-closed rule is missing (change 4).
- **Are the no-cache paths right?** Not completely. They miss `/`, `/sw-kill.js`, `/sw-offline-fallback.js` and the manifest `Content-Type` (ADR-0010 D4). The `/index.html` rule does not match `/` or deep links, because Netlify matches the request path (change 5).
- **Other checks:** `.env.example` holds dummy values only. `publicConfig.ts` reads only the two allowed names. `release-flags.json` is validated strictly.

## Required changes
1. **Medium:** `scripts/secret-scan.sh:20-21`, `.github/workflows/ci.yml:43-45`. Replace the env-var override with an explicit argument (`--dir <path>`) used only by `secret-scan-selftest.sh:12`. Exit non-zero when the directory is missing or contains 0 files, and when repo mode lists 0 files. Add self-test cases for an empty directory and a missing directory.
2. **Medium:** `web/scripts/write-version-json.mjs:43-50`. The Netlify build is the only place where real values exist, and CI never scans that `dist`. Make the build fail in two cases: `VITE_SUPABASE_PUBLISHABLE_KEY` is set and does not start with `sb_publishable_`, or `dist/` contains `sb_secret_`, a `gh[pousr]_`/`github_pat_` token or an `eyJ…` JWT. `web/src/config/publicConfig.ts:32` should also treat such a key as demo mode. Add a test for each.
3. **Low:** `.github/workflows/ci.yml:19-21`. Add the A2-S-16 verification step: fail if any `uses:` in `.github/workflows/*.yml` does not end in `@<40 hex>`.
4. **Low:** `web/scripts/commit.mjs:7-11`, `web/scripts/write-version-json.test.ts:14`. Make the git lookup injectable. Add tests that `CONTEXT=production` with no usable commit throws and that a non-hex `COMMIT_REF` falls back (contract §6).
5. **Low:** `netlify.toml:34-58`. Add `no-cache` for `/`, `/sw-kill.js` and `/sw-offline-fallback.js`, and `Content-Type: application/manifest+json` on the manifest (D4). Record a header check on a deep link (for example `/procurement`) in `docs/devops/runbook.md`.
6. **Low:** `scripts/secret-scan.sh:33,35`. Match hosts case-insensitively (`grep -IhoiE`) and lower-case the label before the placeholder test. Add an upper-case self-test case.
7. **Low (docs):** `docs/devops/environments.md:34-35,38`. Line 38 still says SHA pinning is pending. Update it, and update the header list after change 5.

## Non-blocking (track)
- `scripts/check-vite-env.sh:7` covers only `web/src` and `.env*`. A2-S-07 is met, but consider adding `web/vite.config.ts` (`envPrefix`, `define` of `process.env.*`) and `web/netlify/` (WP3).
