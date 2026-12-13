# ADR-0010: PWA caching, controlled updates and service-worker kill switch

Status: Proposed
Date: 2026-12-13   Deciders: owner (OD-4, OD-10, OD-11 approved 2026-12-13); Viktor (Software Architect, author), from
Mateo's interview. Reviewers (R1): Mateo, Zara. Related: [ADR-0011](ADR-0011-external-data-and-multi-currency.md),
[ADR-0013](ADR-0013-local-data-safety-schema-evolution.md), [ADR-0014](ADR-0014-local-ai-runtime-integrity.md),
[`version-json-contract.md`](../architecture/version-json-contract.md), [overview](../architecture/overview.md).

Evidence tags as in `docs/README.md`; `[DECIDED OD-n]` = owner brief 2026-12-13. Interview sources:
`docs/interviews/2026-12-12-pwa-mobile-engineer.md` (Mateo §1–§3), `…-security-reviewer.md` (Zara §8, A2-S-11),
`…-api-integration-engineer.md` (Ines §6).

## Context
R11 and OD-10 require an installable, mobile-friendly PWA with offline business-data access and controlled updates.
Today `web/public/` has no manifest, service worker (SW), PNG icons or offline page, and only `/assets/*` has a cache
header (`netlify.toml`). Forces:

- **OD-11** `[DECIDED]`: never cache authenticated responses, privileged functions or credentials; SW recovery must not
  delete business data, conversation history, generated agents or downloaded AI models.
- **OD-4** `[DECIDED]`: do not cache the Frankfurter and Nager hosts in the SW; one validated app-level cache owns them.
- Business data is the only copy, in `localStorage` key `aerotrack:db` (ADR-0002); chats and generated agents are in
  `aerotrack:ai-chats` and `aerotrack:custom-agents`; model weights are in Cache API `aerotrack-local-models-v1`
  (`web/src/ai/download.ts`).
- A2-S-11: a security fix can sit behind an ignored update prompt; a bad SW is hard to recall.
- Deploy Previews have their own origins and would register their own SWs (Mateo risk 11).
- vite-plugin-pwa `generateSW` precaches the build output; `navigateFallback` and `navigateFallbackDenylist` control
  navigations `[VERIFIED]` ([a2-03 §2](../research/a2-03-pwa.md)).

## Options considered
1. **vite-plugin-pwa `generateSW`, precache the shell only, no runtime caching of third-party or privileged hosts,
   `registerType: 'prompt'` with forced security updates, prepared kill-switch SW** (Mateo final position).
2. Same, but stale-while-revalidate for the external API hosts (original `pwa-offline` skill and a2-03 §3 row).
3. Hand-written SW (`injectManifest`) with custom logic.
4. Auto-update (`registerType: 'autoUpdate'`).

## Decision
**Option 1.**

### D1. Cache rule table (Mateo §3b, final)

| Resource | Rule | Why |
|---|---|---|
| Hashed `/assets/*.js`, `*.css`, fonts, icons, `manifest.webmanifest` | **Precache** (Workbox revisioned) | Offline start |
| `/index.html` | **Precache** + `navigateFallback` | SPA routes offline |
| `/offline.html` | **Precache**; served for navigations only when the precached shell itself is missing, by a tiny custom file `web/public/sw-offline-fallback.js` (≤ 30 lines: `setCatchHandler` for `request.mode === 'navigate'` returning the precached `/offline.html`) loaded through Workbox `importScripts` from the plugin's `generateSW` config, because `generateSW` does not expose `setCatchHandler` itself. If WP4.1 shows `importScripts` cannot reach the precache, the row is downgraded: no `offline.html`, the in-app offline banner is the fallback (recorded in WP4.1, no ADR change needed) | Last-resort fallback (deep links offline render the shell and the app's NotFound page, not this page) |
| `/assets/ort-wasm*` (~27 MB) | **Excluded** (`globIgnores`) | Install size |
| Self-hosted LiteRT runtime under `/litert/` (ADR-0014) | **Excluded**; never intercepted | Size; integrity handled by ADR-0014 |
| Large lazy chunks (transformers.js, charts) | **Measured in WP4.1**; explicit `maximumFileSizeToCacheInBytes` budget, nothing silently skipped | Workbox default per-file limit `[ASSUMPTION]` 2 MiB |
| `/.netlify/functions/*` | **No route (network)**; in `navigateFallbackDenylist` | Authenticated, per-user (OD-11) |
| Supabase project origin | **No route (network)** | Tokens, roles |
| `api.github.com` | **No route**; the browser never calls it (functions only) | Privileged |
| `api.frankfurter.dev`, `nagerholidays.com` | **No route (network-only in the SW)** | OD-4; the app cache owns these (ADR-0011) |
| `huggingface.co`, `*.hf.co` | **Never intercepted** | `aerotrack-local-models-v1` is managed by `ai/download.ts` |
| `/version.json` | **No route**; `navigateFallbackDenylist`; `no-cache` header | Deploy polling must see the live value |
| `/sw.js` | Never cached by the SW; denylisted; `no-cache` header | Update path |
| Opaque, non-200, or credentialed responses | **Never stored** | Zara §8 |

- Unlisted cross-origin requests have **no route**, so they go to the network; the SW never calls `respondWith` for
  them.
- Workbox `cacheId` / cache-name prefix is **`aerotrack-sw`**. `cleanupOutdatedCaches: true` touches Workbox precache
  caches only.
- `skipWaiting` and `clientsClaim` are **off** (D3 controls activation).

### D2. Registration scope
- Every build emits `sw.js`, but the app **registers it only in a production-context build**: the build maps Netlify
  `CONTEXT === 'production'` to a compile-time constant (same define mechanism as `__APP_COMMIT__`, e.g.
  `__PWA_REGISTER__`), and registration is additionally skipped when `location.hostname` is `localhost` or
  `127.0.0.1` (Mateo decision 9, R1 change 6). No hostname literal, so a later custom domain keeps working. Deploy
  Previews and branch deploys emit `sw.js` but never register it. Local Playwright offline tests set the define
  through a build mode, **not** a new `VITE_` variable (the CI allowlist permits only the two public Supabase names,
  ADR-0009 D2). `CONTEXT` availability is `[NEEDS VERIFICATION]` (Owen WP1.7); fallback: absent `CONTEXT` means
  "not production", so the SW is not registered (fail safe).
- Scope `/`, `start_url` `/`, `display: standalone`, manifest generated by the plugin (Mateo §1a). The A1 origin is
  separate, so no A2 SW, cache or storage can affect `aerotrack-mro.netlify.app` `[VERIFIED]` (same-origin model).

### D3. Update flow
```mermaid
stateDiagram-v2
  [*] --> Running
  Running --> Checking: visibilitychange / interval
  Checking --> Running: same commit
  Checking --> Waiting: new SW installed (waiting)
  Waiting --> Prompted: no open form / unsaved draft
  Waiting --> Waiting: form open (defer)
  Prompted --> Reloading: user selects Reload
  Prompted --> Running: Later (non-security)
  Checking --> Required: version.json security=true and commit differs
  Required --> Reloading: user saves, then Update now (not dismissible)
  Reloading --> [*]: updateServiceWorker(true)
```
- `registerType: 'prompt'`: a new SW installs and waits; a "New version available" prompt offers Reload and Later.
- The prompt is **deferred** while a modal form is open or the store has an unsaved draft, so code never changes
  under unsaved input.
- Update checks run on `visibilitychange` and on a coarse interval (60 min `[ASSUMPTION]`).
- **Security releases** (A2-S-11): when `/version.json` has `security: true` and its `commit` differs from the
  embedded `__APP_COMMIT__`, the app shows a non-dismissible "Update required" notice after the user can save, and
  privileged console actions are disabled until reload. Functions refuse privileged writes from a client whose commit is not exactly the function's own build commit (`409 client_outdated`, version-json contract); this is a stale-client guard, not an authorization control. Fields,
  build source and polling are defined in [`version-json-contract.md`](../architecture/version-json-contract.md)
  (Arjun, WP1.4); `COMMIT_REF`/`CONTEXT` availability at build is `[NEEDS VERIFICATION]` with a safe fallback there.
- **Other open tabs** (R1 change 3): after Reload in tab A (`updateServiceWorker(true)`), the new SW controls tab B
  on its next navigation and `cleanupOutdatedCaches` removes the old hashed chunks, so tab B's lazy chunk imports can
  fail (and the SPA catch-all may answer them with `200` HTML). Rules: (a) every tab listens for `controllerchange`
  and shows the same deferred "Reload" notice (form-deferral rules apply); (b) a global chunk-load failure handler
  (dynamic `import()` rejection or a module served as HTML) shows "A new version is available. Reload" instead of a
  blank screen, and never reloads automatically. The data side is already safe: ADR-0013 makes a stale tab read-only
  after a migration. Playwright case (WP4.1): two pages, A accepts the update, B navigates to a lazy route → B shows
  the Reload notice, no blank page, `aerotrack:db` unchanged.
- **Ordering with data safety:** the forward-compatibility guard of ADR-0013 ships and is deployed before any build
  that raises `SCHEMA_VERSION`; after that only the tab running new code migrates. The schema-bump release (WP2.2)
  sets `minClientCommit` to at least the ADR-0013 floor commit and is released as `security: true`, so no pre-floor
  tab survives the first migration unprompted (R1 suggestion S1, adopted).

### D4. Headers (Owen, `netlify.toml`, WP1.7)
`Cache-Control: no-cache` on `/sw.js`, `/sw-kill.js`, `/sw-offline-fallback.js`, `/index.html` and `/`,
`/version.json`, `/manifest.webmanifest` (+ `Content-Type: application/manifest+json`) and `/offline.html`; moderate
`max-age` for `/icons/*` (non-hashed names). `/assets/*` keeps `immutable`; Workbox runtime files `/workbox-*.js` are
content-hashed and may stay `immutable`. Deep links are served `index.html` by the catch-all rewrite; Owen verifies in
WP1.7 with a header check on a deep link that the `no-cache` header also applies there. The existing CSP already permits the SW and manifest (`worker-src 'self'`,
`default-src 'self'`). Netlify's default revalidation for non-hashed files is `[NEEDS VERIFICATION]`; the explicit
headers make it irrelevant. Because the SPA catch-all returns `index.html` with `200` for missing files `[REPORTED]`,
WP4.1 adds a test that a bogus `/assets/x.js` is never stored.

### D5. Kill switch (OD-11, TA-SW-03, TA-LD-04)
- A prepared `web/public/sw-kill.js` (WP4.1) is **served in place of `sw.js` by a kill build**: Owen's runbook
  procedure builds with a compile-time kill flag that (a) emits the kill script as `/sw.js` (the browser compares the
  bytes of the registered URL, so it installs it as an update) and (b) compiles the app with SW registration **off**.
  No `netlify.toml` rewrite is used for this. `/sw-kill.js` itself is also deployed in normal builds (for the
  rehearsal) and carries `no-cache` (D4).
- Kill sequence: `skipWaiting` → delete **only** caches whose name starts with `aerotrack-sw-` (and Workbox-default
  `workbox-precache*` if present) → `registration.unregister()` → reload controlled clients only when no form is open,
  otherwise show a reload notice (unsaved input is never discarded).
- **No re-registration loop:** the kill build's app never calls `register()`, so after the kill SW unregisters itself
  no new SW is installed. A later normal build re-enables registration deliberately. (A `version.json` flag is not
  needed for this.)
- It **never** deletes `aerotrack-local-models-v1` and **never** touches `localStorage` or IndexedDB, so business
  data, chats, generated agents and models survive (OD-11, ADR-0013). Test: after kill, `caches.keys()` equals the
  pre-kill set minus the `aerotrack-sw-` / `workbox-precache` names, and `aerotrack-local-models-v1` is present.
- `Clear-Site-Data` is a last resort, only with `"cache"`, only after a rehearsal shows it leaves
  `aerotrack-local-models-v1` intact `[NEEDS VERIFICATION]`; **never** `"storage"` or `"*"`. Safari ignores it
  `[NEEDS VERIFICATION]`, so Safari relies on the kill-switch SW.
- Reach: browsers re-check `sw.js` on navigation; with `no-cache` the kill switch reaches users on their next visit.
- Rehearsal: local preview build (previews never register, D2), asserting the registration is gone and that
  `aerotrack:db`, `aerotrack:ai-chats`, `aerotrack:custom-agents` and `aerotrack-local-models-v1` are unchanged.

### D5a. Rollback rules for the service worker (R1 change 1)
- Netlify's SPA catch-all returns `index.html` with `200` for a missing `/sw.js` `[REPORTED]`. After a rollback to a
  deploy without a SW, the update check fails on the MIME type and the installed SW keeps serving its stale shell.
- **SW rollback floor** = the first build that ships `sw.js` (recorded by Owen in the runbook, WP1.7/WP4.1, next to
  the ADR-0013 data floor).
- Rollbacks **at or above** the floor are safe: the browser sees a different `sw.js`, installs it and follows the
  normal prompt flow (D3).
- A rollback **below** the floor must be preceded by deploying the kill switch (D5) and waiting for it to reach users.
- No redirect or rewrite may match `/sw.js`, `/sw-kill.js`, `/sw-offline-fallback.js`, `/workbox-*.js` or
  `/manifest.webmanifest`; WP1.7 adds a header/redirect test for these paths.

### D6. Offline behaviour
| Feature | Offline |
|---|---|
| Shell, all routes, demo data, edits, export | Works (precache + `localStorage`) |
| Existing chats and generated agents | Readable |
| Local AI with a downloaded model | Only if the runtime files are still in the browser HTTP cache `[ASSUMPTION]`; not guaranteed (D7) |
| FX rates and holidays | Last validated app-cache value with date and source, else "Unavailable" (ADR-0011) |
| Sign-in, sign-up, reset | No (Supabase) |
| Agent Console propose, approve, commit, merge | Disabled with an explanation; **never queued** |

Installation guidance on iOS states "export your data first", because an installed iOS web app has its own storage
container `[REPORTED]` (Mateo §1b); export/import is ADR-0013.

### D7. Deferred (lean)
- **Opt-in AI runtime cache** (Mateo decision 4): deferred. Not trivial (needs Arjun's runtime paths from ADR-0014,
  an extra cache name, deletion wiring). Consequence: offline AI after eviction needs a connection; How It Works says
  so honestly.
- Background sync, push notifications, periodic sync: out of scope.

## Rationale
- One cache per concern: precache for the shell, the validated app cache for external data (ADR-0011), the model
  cache for weights. Option 2 adds a second, unvalidated cache that cannot explain its own "retrieved at" and is a
  poisoning surface (Ines §6, Zara §7, Mateo §3a).
- `generateSW` keeps the manifest and precache list consistent with the build; option 3 adds custom SW code to
  maintain and review.
- Auto-update (option 4) can swap code under an unsaved form; prompt plus forced security updates covers both safety
  and urgency.
- Production-only registration avoids stale preview SWs and keeps previews simple.

## Consequences
- Positive: installable app with offline business data; no authenticated, privileged or third-party response is ever
  in Cache Storage; a recall path exists that preserves all user data and models.
- Negative: previews cannot demonstrate offline behaviour; offline AI is best-effort; users can postpone
  non-security updates.
- Supersedes in part: the `pwa-offline` skill line "External API responses: stale-while-revalidate" and the
  Frankfurter/Nager row of [a2-03 §3](../research/a2-03-pwa.md). Amendments are filed by Quinn in WP1.11 (skill,
  a2-03 §3 note, Mateo's examples 02 and 03). This ADR does not edit those files.
- Follow-up: WP1.7 headers, `version.json` writer, SW and data floors in the runbook, kill-build procedure; WP4.1
  plugin, icons, `offline.html` + `sw-offline-fallback.js`, `sw-kill.js`, update prompt, `controllerchange` and
  chunk-load handlers, cache-content and two-page Playwright assertions; WP4.4 safe areas, `viewport-fit=cover`,
  theme-color metas, Android install button and iOS Add-to-Home-Screen sheet; P-C real-device checks (owner device
  availability is an open question, `[NEEDS VERIFICATION]`).

## Compliance/security notes
- OD-11 and A2-S-11 are the binding constraints; Zara reviews WP4.1 cache contents (gate item 8). R1 review:
  `docs/reviews/a2/WP1.2-ADR-0010-pwa-mobile-engineer.md` (changes 1–6 applied in D1, D2, D3, D4, D5, D5a).
- Threat coverage (`docs/security/threat-model.md` §7.5.5): TA-SW-01 (D1), TA-SW-02 (D3 security releases), TA-SW-03
  (D5), TA-SW-04 (D1, OD-4), TA-SW-05 (D6, never queued).
- Manifest name and description keep the educational-prototype wording; icons are a synthetic glyph, no real brand.
- `[NEEDS VERIFICATION]` kept: `COMMIT_REF`/`CONTEXT` at build (contract doc), Clear-Site-Data effects, Safari and
  iOS behaviour, Netlify default revalidation, Workbox per-file limit.
