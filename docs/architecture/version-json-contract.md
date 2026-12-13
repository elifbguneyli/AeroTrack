# `/version.json` contract (deploy confirmation, forced updates)

Status: **Proposed** (2026-12-13) · Owner: Arjun · Implementers: Owen (writer, headers; WP1.7), Mateo (SW; WP4.1),
Arjun (console polling; WP5.1), Diego (function check; WP5.2) · Reviewers: Viktor, Zara
Sources:
- Viktor decision 6
- Mateo §3c-6 and decisions 2 and 6
- Zara A2-S-11 and §8
- ADR-0012 §10

## 1. Shape
```json
{ "app": "aerotrack", "commit": "<40 lower-case hex> | \"local\"", "context": "production | deploy-preview | branch-deploy | dev",
  "builtAt": "<ISO-8601 UTC>", "schemaVersion": 1, "security": false, "minClientCommit": "<40 hex, optional>" }
```

| Field | Rule |
|---|---|
| `app` | Always `"aerotrack"`. |
| `commit` | `^[0-9a-f]{40}$` or `"local"`. |
| `context` | One of the four values listed. |
| `builtAt` | `new Date().toISOString()`. |
| `schemaVersion` | Integer ≥ 1. Equals `SCHEMA_VERSION` in `web/src/data/persistence.ts` (read by the writer; a unit test asserts equality). |
| `security` | Boolean. |
| `minClientCommit` | Absent, or 40 hex. |

- The file is under 1 KB.
- Clients validate the known keys strictly and **ignore unknown keys** (forward-compatible). An invalid file means
  "unknown". It is never treated as "deployed".

## 2. Build source (`web/scripts/write-version-json.mjs`, run after `vite build`)
**`commit`:**
1. Netlify `COMMIT_REF` `[NEEDS VERIFICATION]`, if it matches 40 hex.
2. Otherwise `git rev-parse HEAD`, if available.
3. Otherwise `"local"`.

**`context`:**
- Netlify `CONTEXT` `[NEEDS VERIFICATION]`, if it is one of the three Netlify values.
- Otherwise `"dev"`.

**Fail closed:** `context = production` with `commit = "local"` fails the build. Production must be confirmable.

**`security` and `minClientCommit`:**
- They come from a committed, reviewed file `web/release-flags.json`: `{"security": false, "minClientCommit": null}`.
  The file is listed in Class C (ADR-0012 §3).
  - **Decided** (accepted by Zara, R1): a committed file, not env vars. It is reviewed and auditable, and it needs no
    redeploy-only flag.
  - The writer validates it strictly: exactly the keys `security` (boolean) and `minClientCommit` (null or
    `^[0-9a-f]{40}$`). Anything else fails the build.
- The same computed commit feeds Vite `define: { __APP_COMMIT__ }`, so the bundle and the file can never disagree.
- The file is written into `dist/` after the build, so the precache manifest never lists it.

## 3. Serving and caching
- `netlify.toml`: `/version.json` gets `Cache-Control: no-cache` (Owen).
- Service worker: not precached, no runtime route, and listed in `navigateFallbackDenylist` (Mateo). It is never cached.
- Clients fetch it with `fetch('/version.json', { cache: 'no-store' })`.

## 4. Deploy confirmation (console, after `MERGED`)
1. Poll at 5 s, multiplying the interval by 1.5 each time up to a 30 s cap, with a **10-minute** deadline.
2. Pause while offline or while the tab is hidden; resume on `online` or `visibilitychange`. Stop on unmount.
3. If `commit === mergeSha` and `context === 'production'`, show **"Deployed <sha7>"** and stop.
4. If a different valid commit appears, show "A newer deploy (<sha7>) is live; this merge may be included, but it was
   not confirmed". Commits have no order, so the console never guesses ancestry.
5. If the deadline passes, show "Not confirmed within 10 minutes; check Netlify deploys". Never claim success.

## 5. Updates and minimum client
The client compares `__APP_COMMIT__` with the live `commit`:

| Live state | Client behaviour |
|---|---|
| Same commit | Nothing. |
| Different, `security: false`, no `minClientCommit` | The normal "New version available" prompt (`registerType: 'prompt'`, deferred while a form is open). |
| Different, and `security: true` or `minClientCommit` present | A blocking "Update required" message, shown after the user can save. The update is applied when no form is open. |

`minClientCommit` is a **sticky security floor**:
- It keeps forced updates on across later non-security deploys until it is removed from `release-flags.json`.
- Its value records which release set the floor.
- Commits are never compared for order. Any client not on the live commit is forced while the floor is set. The cost
  is an extra reload.
- I rejected ancestry checks through the GitHub compare API: that adds a token call to every client. I also rejected
  build-time ordering: that needs a new field.

**Server check (privileged writes, WP5.2):**
- Requests carry `X-AeroTrack-Client-Commit`. It is client-supplied, so it is a **stale-client guard only, never an
  authorization control** (threat model TA-FN-07). Authorization stays with `requireRole`, `aal2` and the approval
  binding (ADR-0012).
- Approve, reject, commit and merge return **409 `client_outdated`** unless the value equals the function's own build
  commit.
- Functions and the SPA ship in the same atomic deploy, so this also catches stale UIs calling changed contracts.
- **The function's own commit** is a constant generated at build by the same code that computes `__APP_COMMIT__` (§2).
  It is not a runtime `COMMIT_REF` read.
  - A constant that is missing or `"local"` in production → privileged writes return 503 `not_configured`.
- The check is exact equality, so no ordering is needed. A client below `minClientCommit` is never on the live commit,
  and is therefore refused too. ADR-0010's wording is aligned to this by Viktor.

## 6. Tests
**Writer:**
- fallbacks;
- the fail-closed production rule;
- `schemaVersion` equality;
- the output shape.

**Parser:**
- rejects bad hex and a bad context;
- ignores unknown keys.

**Polling (fake timers):**
- success;
- a different commit;
- the timeout;
- offline pause.

**SW cache-content test:** no cache entry for `/version.json` (Rafael).
