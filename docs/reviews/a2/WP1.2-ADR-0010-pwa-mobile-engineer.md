# R1 review: ADR-0010 (PWA caching, updates, kill switch), by Mateo (PWA / Mobile)

Date: 2026-12-13. Reviewed: `docs/decisions/ADR-0010-pwa-caching-update-and-kill-switch.md` against my interview (§2, §3)
and the WP1.6 code (`web/src/data/{store,persistence,backup}.ts`, read-only). Evidence tags as in `docs/README.md`.

**Verdict: ACCEPT WITH REQUIRED CHANGES**

## Checklist

| Check | Result | Evidence |
|---|---|---|
| Cache table matches §3b | PASS | All 13 rows carried over; API hosts network-only (OD-4), HF never intercepted, `/version.json` and `/sw.js` denylisted, opaque/non-200 never stored |
| Cache prefix `aerotrack-sw`, `cleanupOutdatedCaches` limited to Workbox precache | PASS | D1 notes |
| Kill switch never touches `aerotrack-local-models-v1`, `localStorage`, IndexedDB | PASS | D5; deletes only `aerotrack-sw*` and `workbox-precache*` |
| `Clear-Site-Data` limited to `"cache"`, never `"storage"`/`"*"`, Safari caveat | PASS | D5 |
| Update flow: prompt, deferral with open form/draft, visibilitychange + interval, forced security update | PASS with gaps | D3; see R3, R4 |
| Production-only registration, no new `VITE_` var | PASS with gap | D2; see R5 |
| Headers | PASS with gap | D4; see R6 |
| Ordering with data safety (forward guard before schema bump) | PASS with gap | D3 last bullet; see S1 |
| Matches code: SW never reads `aerotrack:*`; data layer independent of SW | PASS | `web/src/data/*` has no SW/Cache API use; D6/ADR-0013 D6 consistent |
| Rollback behaviour | **FAIL** | not covered; see R1 |
| Multi-tab behaviour of the SW update | **FAIL** | not covered; see R3 |

## Required changes

1. **D5 / new "Rollback" subsection (ADR-0010).** Add SW rollback rules. Netlify's SPA catch-all returns `index.html` with
   `200` for a missing `/sw.js` `[REPORTED]`. Rolling back production to a deploy that predates the first SW therefore makes the
   update check fail on MIME type, and the already-installed SW stays alive and keeps serving its stale precached shell. State:
   (a) the first SW-bearing build is a rollback floor like ADR-0013's, recorded by Owen in the runbook (WP1.7);
   (b) rollbacks at or above that floor are safe (browser sees a different `sw.js`, installs it, normal prompt flow);
   (c) a rollback below it must be preceded by deploying the kill switch; (d) no redirect/rewrite may match `/sw.js`,
   `/sw-kill.js`, `/workbox-*.js`, `/manifest.webmanifest`.
2. **D5 (kill switch), mechanism and re-registration.** Specify how `sw-kill.js` is served "in place of `sw.js`" (build mode that
   emits it as `/sw.js`, or a `200` rewrite `/sw.js` -> `/sw-kill.js` in `netlify.toml`) and that it carries the same
   `no-cache` header. Also specify what stops the app re-registering `/sw.js` after the kill SW unregisters itself (for example the
   kill build also ships with registration off, or the app skips registration when `version.json` says `swKill: true`).
   Otherwise every load re-installs and re-kills in a loop.
3. **D3 (update flow), other open tabs.** Add the multi-tab rule. After Reload in tab A (`updateServiceWorker(true)` ->
   skip waiting -> `clientsClaim` is off, but the new SW still takes control of tab B on its next navigation, and
   `cleanupOutdatedCaches` removes the old hashed chunks), tab B's lazy chunk imports can 404 and fall into the SPA catch-all
   (`200` HTML). Specify: a `controllerchange` listener in other tabs shows the same deferred "Reload" notice, and a chunk-load
   failure handler offers Reload instead of a blank screen. The data side is safe (ADR-0013 makes the stale tab read-only
   after a migration), but the code side needs a stated behaviour and a Playwright case (two pages, A updates, B navigates).
4. **D1 `offline.html` row (mechanism).** `generateSW` does not expose `setCatchHandler`. State how the last-resort page is
   served (`importScripts` of a small custom file via the plugin, or `injectManifest` for that one file) or downgrade the row to
   "WP4.1 decides; fallback is the in-app offline banner". Do not leave a behaviour in the table that the chosen plugin mode cannot
   produce. Option 3 was rejected for custom SW logic, so any custom file must stay tiny and be named here.
5. **D4 headers.** Add `/sw-kill.js` (`no-cache`) and state that `/workbox-*.js` is hashed and may stay `immutable`.
   Confirm `/` and `/index.html` `no-cache` apply after the catch-all rewrite (the rewrite serves `index.html` for deep links;
   Owen verifies with `curl -I` on a deep link in WP1.7).
6. **D2 (registration scope).** The text hard-codes the hostname while saying the test mode must be a compile-time define.
   Pick one rule: register only when the build is a production-context build (`CONTEXT === 'production'` mapped to a compile-time
   constant, same mechanism as `__APP_COMMIT__`) and `location.origin` is not `localhost`. A hostname literal breaks when the
   owner adds a custom domain, and `deploy-preview` and branch builds must still emit `sw.js` but never register it.

## Suggestions (not blocking)

- S1. D3 ordering: a pre-floor tab can stay open for days (Later, or no SW yet). Make the schema-bump release (WP2.2) a
  `security: true`-style forced update, or set `minClientCommit` to the floor commit, so no pre-floor tab survives the first migration.
- S2. Kill-switch client reload: navigate clients only when no form is open, otherwise show the notice, to avoid discarding an
  in-progress (unsaved) form. Saved data is never at risk.
- S3. Use `startsWith('aerotrack-sw-')` (with the hyphen) plus an explicit allowlist test: after kill, `caches.keys()` equals
  the pre-kill set minus those prefixes, and `aerotrack-local-models-v1` is present.
- S4. Add the install UX (Android `beforeinstallprompt` button, iOS Add-to-Home-Screen sheet), `viewport-fit=cover` and theme-color
  metas to the Follow-up list explicitly; today only "WP4.4 safe areas and install sheet" implies them.
- S5. Note that `navigator.storage.persist()` and the iOS "export first" text are cross-referenced to ADR-0013 D5 (already
  done in D6); add a single link target so Nina does not duplicate the wording.
- S6. Real-device checks (Android Chrome install/offline/update; iPhone Safari Add to Home Screen, storage container) remain
  `[NEEDS VERIFICATION]`; add the owner device question to the ADR's open items.

## Open questions

- Owner/Rafael: are real iOS and Android devices available for P-C? (unchanged from my interview)
- Mateo (Phase 5): does `Clear-Site-Data: "cache"` in Chrome leave `aerotrack-local-models-v1` intact? Still untested.
