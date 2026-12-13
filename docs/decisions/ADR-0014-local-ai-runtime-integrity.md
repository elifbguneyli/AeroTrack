# ADR-0014: Local AI runtime integrity: self-hosted LiteRT-LM, verified Gemma weights, Gemma-only proposals

Status: **Proposed** (2026-12-13) · Deciders: Arjun (agent-console-engineer, owner of the local AI architecture; the
owner delegated these technical decisions on 2026-12-13) · Reviewers (R1): Zara (security, veto), Viktor (architecture)
Owner decisions applied: **OD-13** "Self-host the LiteRT runtime where technically feasible and verify model integrity
without unnecessarily forcing users to download their existing models again" `[DECIDED]`. Also **OD-12** (runtime
integrity, prompt-injection safeguards) and the owner brief line "Qwen must NOT generate code proposals" `[DECIDED]`.
Findings addressed: A2-S-03 (High), A2-S-08 (Medium) from Zara's interview, 2026-12-12.
Related: ADR-0006 (local AI deviation), ADR-0010 (PWA caching), ADR-0012 (agent change pipeline),
`docs/local-ai-architecture.md`.

## Context
- **LiteRT runtime (A2-S-03).** `web/src/ai/models.ts:45` loads the LiteRT-LM WASM runtime from
  `https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.0/wasm/`. `netlify.toml:20` allows that path in `script-src`
  and `connect-src`. There is no Subresource Integrity check. In A2 the same origin holds a `super_admin` Supabase
  session, so a compromised CDN response could act as that user.
- **Model weights (A2-S-08).** `GEMMA_SHA256` (`models.ts:30`) is declared but never checked. `download.ts:52-58`
  verifies only the byte count.
- **Existing caches.** Users (including the owner) already hold the 2.34 GB model in the Cache API
  (`aerotrack-local-models-v1`). OD-13 forbids forcing them to download it again.
- **Proposals.** Qwen2.5-0.5B failed structured output often (`docs/test-report.md`; a2-07 §3). It must never
  produce code proposals.
- **Sandbox limit.** The sandbox has no WebGPU, so nothing here is a real-browser inference result. The owner runs
  the real-browser checks (local-ai-runtime skill).

## Evidence gathered for this decision (2026-12-13, read-only)
**Package and supply chain** (from `web/node_modules`, `web/package-lock.json` and the npm registry tarball):

| Item | Value | Tag |
|---|---|---|
| Package | `@litert-lm/core` **0.20.0** (exact pin in `web/package.json`), Apache-2.0, depends on `@litertjs/wasm-utils` 2.6.0 | `[VERIFIED]` package.json |
| Lockfile | `resolved` `https://registry.npmjs.org/@litert-lm/core/-/core-0.20.0.tgz`, `integrity` `sha512-F89VykxY1aIGeB5TzkASMwaYPGgOd8AFxURPHvnnz4CoRm9yLn/IMJvtnCxsuBOCsIKClnheJz+NmwtEDXSOBg==` | `[VERIFIED]` package-lock.json |
| Registry tarball | `npm pack @litert-lm/core@0.20.0` into a scratch directory gave 36,537,061 bytes. Its sha512 **equals** the lockfile `integrity`. All 8 `wasm/` files in the tarball are byte-identical (SHA-256) to `web/node_modules/@litert-lm/core/wasm/`. The tarball has 174 files, the same count as the installed package | `[VERIFIED]` measured |

**Runtime files** (the complete `wasm/` folder; the `dist/` JS loader is already bundled by Vite into our own assets):

| Variant (chosen at runtime) | File | Bytes | SHA-256 |
|---|---|---:|---|
| relaxed SIMD + JSPI | `litertlm_wasm_internal.js` | 297,501 | `9d4bc52ef0fe3d0158cdb1358bf3877d76ba160d805c51112818d83d88544c4b` |
| | `litertlm_wasm_internal.wasm` | 23,695,319 | `22047d315996978099c204e7664c0b8011a4937d7e54b5a4d209dcc29a410c2b` |
| relaxed SIMD, no JSPI | `litertlm_wasm_asyncify_internal.js` | 305,070 | `d061ba60a6912aeb568428bd8d6d350c0245fd1f5119f0e1c89376a31f2c10bf` |
| | `litertlm_wasm_asyncify_internal.wasm` | 36,439,447 | `0337eea19fe42c1d3bda45e9e43b27a03bca398339769660d6d005027344653c` |
| no relaxed SIMD, JSPI | `litertlm_wasm_compat_internal.js` | 297,741 | `853c66e7ca4106e6d4a057a3aa371e809d4c3147788e3c5bcf05d8611af3a70f` |
| | `litertlm_wasm_compat_internal.wasm` | 23,518,973 | `76cd5145ff1a018c8854104933efb5c9cf0bf16719467e16e1eff3f1da297444` |
| neither | `litertlm_wasm_compat_asyncify_internal.js` | 305,281 | `ce1b6ed02b4d8769e126ee96b3fb959132bbb9dd57e3d26989c5a33d1eec428b` |
| | `litertlm_wasm_compat_asyncify_internal.wasm` | 36,263,043 | `64bc69881be4953d5e69aef035e52bc0c818e82e9b71ba437e7aa5135c96582a` |
| **Total** | 8 files | **121,122,375** | One browser downloads one pair: 23.8–36.7 MB |

**How the loader works** (read from the installed sources):
- **Variant choice.** `dist/load.js` picks the variant from two feature tests: `supportsFeature('relaxedSimd')` (a
  WebAssembly instantiate probe) and `supportsFeature('jspi')` (`'Suspending' in WebAssembly`). The same browser
  always gets the same file, but different browsers get different files.
- **Same-origin base accepted.** `dist/load_litertlm.js` `getOrLoadGlobalLiteRtLm(path)` accepts any directory URL
  (default `LiteRtLm.DEFAULT_WASM_PATH`, the jsDelivr path in `dist/litertlm_web.js`). `appendPathSegment` joins the
  directory and the file name. A same-origin base such as `/litert/0.20.0/` is therefore accepted `[VERIFIED]`, by
  reading the code.
- **Script injection.** `@litertjs/wasm-utils` `createWasmLib` → `runScript` injects
  `<script src=… crossOrigin="anonymous">` into `document.body`. It never sets an `integrity` attribute, and the API
  offers no way to pass one. So SRI is not available through the library `[VERIFIED]`, code.
- **Wasm location.** The Emscripten glue sets `scriptDirectory = new URL(".", document.currentScript.src)` and loads
  the `.wasm` as `scriptDirectory + name` via `fetch(…, {credentials: "same-origin"})` and
  `WebAssembly.instantiateStreaming`. On a wrong MIME type it falls back to ArrayBuffer instantiation. The
  `.wasm` therefore loads from wherever the `.js` came from. The glue references no other host at runtime: the URLs
  found in it are documentation comments `[VERIFIED]`, by grep.
- **No extra CSP needs.** The glue has no `eval(`, `new Function` or `new Worker`. It needs `'wasm-unsafe-eval'`
  (already present) and nothing more `[VERIFIED]`, by grep.

**Hash speed** (in-house SHA-256 feasibility). I wrote a scratch prototype of an incremental FIPS 180-4 SHA-256 in plain
JavaScript (not repository code):
- It passes the four standard vectors: `abc`, the empty string, the 448-bit `abcdbcdecdefdefg…nopq`, and one million `a`.
- It matches `node:crypto` on 1,000,003 random bytes fed in odd 4,099-byte chunks.
- Throughput on Node 22.23.5 (V8) in this sandbox: **131–149 MiB/s** over two runs, which is **about 15–17 s for the
  2,340,870,772-byte model** `[VERIFIED]`, measured in the sandbox. The owner's laptop browser will differ;
  WP1.9 records the real figure.
- `crypto.subtle.digest` is one-shot (it takes the whole buffer), so it cannot hash 2.34 GB in a stream
  `[INDUSTRY PRACTICE]`; Zara §8 makes the same point.

**Not verifiable here:** Netlify's limits for large static files. `docs.netlify.com` cannot be reached from this
session (DNS blocked), so this stays `[NEEDS VERIFICATION]`. `docs/local-ai-architecture.md` already flagged it.

## Options considered
| Topic | Options | Chosen |
|---|---|---|
| LiteRT hosting | (1) keep the pinned jsDelivr path + MFA + risk acceptance; (2) self-host the one variant current Chrome picks; (3) **self-host all four variants** under a versioned same-origin path with a committed hash lock | **(3)** |
| Runtime integrity check | (1) SRI on the injected script (impossible through the library API); (2) fetch, hash and run via a `blob:` URL (needs `blob:` in `script-src`, which weakens the CSP); (3) **build-time hash lock + same-origin hosting** | **(3)** |
| Model hashing | (1) `crypto.subtle` (no streaming; 2.34 GB in memory); (2) an npm SHA-256 library; (3) **in-house incremental SHA-256 in a worker with NIST vectors** | **(3)** (P-7: no new dependency) |
| Existing caches | (1) force a re-download; (2) trust them silently; (3) **keep them, mark them unverified, offer a one-time local Verify** | **(3)** (OD-13) |
| Proposal engine guard | (1) UI-only; (2) **one engine guard in the only proposal code path + tests + server class limits** | **(2)** |

## Decision

### 1. Self-host the LiteRT-LM runtime (closes A2-S-03 when deployed)
1. **Location:** `dist/litert/0.20.0/` holds all eight files above. Then
   `LITERT_WASM_BASE = '/litert/${LITERT_VERSION}/'`. The version in the path makes long-lived caching safe and makes
   a version bump visible in review.
2. **Why all four variants:**
   - The variant depends on the browser's relaxed-SIMD and JSPI support. Shipping one would break every browser that
     picks another, and the sandbox cannot test real browsers.
   - The deploy grows by 121 MB, but each visitor downloads only one 24–37 MB pair, and only after consenting to Gemma.
   - Unchanged files are not uploaded again on later deploys (Netlify deduplicates by file digest)
     `[INDUSTRY PRACTICE]`, `[NEEDS VERIFICATION]`.
   - Narrowing to fewer variants is an optional later change, made only with real-browser evidence of which file each
     target browser loads (DevTools → Network).
3. **Hash lock:** `web/src/ai/litert-runtime.lock.json` (committed, Class C):
   `{"package":"@litert-lm/core","version":"0.20.0","tarballIntegrity":"sha512-F89V…OBg==","files":[{"path":"wasm/litertlm_wasm_internal.js","bytes":297501,"sha256":"9d4b…4c4b"}, …]}`
   It holds all eight entries exactly as in the evidence table.
4. **Build step:** `web/scripts/copy-litert-runtime.mjs`, run after `vite build`:
   - Check that `web/package-lock.json` → `packages["node_modules/@litert-lm/core"]` has the lock's `version` and
     `integrity`.
   - For each lock entry, read the file from `node_modules`, check `bytes` and `sha256`, and copy it to a temporary
     folder.
   - Rename the folder to `dist/litert/<version>/` only if every file matched.
   - On any mismatch, exit 1 and leave no partial output.
   - A `--verify-dist` mode re-hashes `dist/litert/**` in CI.
   - **The chain of trust:**
     1. `npm ci` checks the tarball against the lockfile `integrity` `[INDUSTRY PRACTICE]`.
     2. The script checks the extracted files against the committed lock.
     3. CI re-checks the built output.
   - A lock is only ever regenerated by a human-run `--write-lock` in a reviewed PR.
5. **Unit test:** `LITERT_VERSION` equals the package-lock version, the lock `version` and the path segment, and
   `LITERT_WASM_BASE` is same-origin. This extends the existing pin test in `web/src/ai/ai.test.ts`.
6. **CSP (Owen, WP1.7):** remove **both** jsDelivr entries. The result is `script-src 'self' 'wasm-unsafe-eval'`
   and `connect-src 'self' https://huggingface.co https://*.hf.co`, plus the origins ADR-0008 and ADR-0011 add.
   `worker-src 'self'` stays, for the hash worker.
7. **Headers (Owen):**
   - `/litert/*`: `Cache-Control: public, max-age=31536000, immutable` (the path is versioned).
   - `/litert/*.wasm`: `Content-Type: application/wasm`. Whether Netlify already does this is `[NEEDS VERIFICATION]`;
     the glue falls back to ArrayBuffer instantiation on a wrong MIME type, so a wrong type costs speed, not function.
8. **Service worker (Mateo, WP4.1):** `litert/**` is excluded from precache (`globIgnores`) and gets no runtime route.
   Mateo's optional opt-in AI-runtime cache (his decision 4) may store these files later, but only after checking
   each one against the lock.
9. **SRI.** There is still no SRI on the injected script; it cannot be added through the library. Same-origin hosting
   puts the runtime inside the same trust boundary as our own JavaScript bundle. The build-time lock is the integrity
   control.
10. **Feasibility gate (W2).** WP1.9 builds it, and the owner confirms on the first A2 Deploy Preview:
    - `/litert/0.20.0/*.wasm` returns 200 with the expected size;
    - Gemma loads in Chrome;
    - there are zero CSP violations;
    - a DevTools Network capture shows **zero requests to `cdn.jsdelivr.net`** during Gemma initialisation;
    - the served `/litert/0.20.0/*` bytes match the lock: at least one file re-hashed with SHA-256, the others
      size-checked.

    Record the result as the A2-S-03 live evidence (gate items 9 and 10).

    If Netlify rejects or truncates the large files, fall back to the pinned CDN, keep A2-S-03 open as a **High
    residual risk** for formal owner acceptance, and rely on the MFA step-up (ADR-0008). Owen's CSP removal and the
    `LITERT_WASM_BASE` change must ship in the same commit group (C2). Otherwise Gemma breaks.

### 2. Verify the Gemma weights without forcing a re-download (closes A2-S-08 when built)
**Pins (unchanged):**
- `GEMMA_REVISION` `2e12bfd869b2962984f97a1f2a26807316d534cc`
- `GEMMA_BYTES` 2,340,870,772
- `GEMMA_SHA256` `d3cfec6ae2e027a994e51366d44dbf522ec7531a4a35fbbfcd3e9cc9b927afc1`

These are the Hugging Face API size and LFS SHA-256, recorded 2026-12-03 in `docs/local-ai-architecture.md` §2,
`[VERIFIED]` then.

**Hashing:**
- In-house incremental SHA-256 in `web/src/ai/sha256.ts`, run in a dedicated module worker. No dependency.
- Tests: the four NIST vectors above plus a randomised chunk-boundary test against `node:crypto` in Vitest.

**Integrity states**, shown in the model card:

| State | Meaning | Chat | Proposals |
|---|---|---|---|
| `absent` | Not downloaded | Download with consent | No |
| `unverified` | Cached before this change (or the marker is missing or invalid) | **Allowed** | No: "Verify the cached model (no download)" |
| `verifying` | Hashing the cached or downloading bytes | Wait | No |
| `verified` | SHA-256 and size match the pins | Allowed | **Yes** |
| `mismatch` | The hash differs | **Not loaded**: unknown bytes are not fed to the WASM parser | No |

**New downloads:**
- `response.body` → byte counter → hash tap → `cache.put(GEMMA_URL, …)`.
- The tap posts a copy of each chunk to the worker. A chunk cannot be transferred, because it still feeds the cache.
  The tap awaits the worker's ack whenever more than 8 MiB is in flight, so memory stays bounded.
- The stream's `flush()` awaits the final digest. A size or hash mismatch throws, so `cache.put` rejects and nothing
  is committed.
- Whether a browser can still commit a partially written entry after the body errors is `[NEEDS VERIFICATION]` in
  the owner's Chrome. The code therefore also calls `cache.delete(GEMMA_URL)` on any error, and a missing marker means
  `unverified`.
- The marker is written only after `cache.put` resolves and the digest matched.

**Existing caches** (OD-13):
- Never deleted and never re-downloaded automatically.
- A one-time **"Verify cached model"** action streams `cache.match(GEMMA_URL).body` through the same worker. It makes
  no network request; a test asserts `fetch` is not called. It takes about 15–20 s on the sandbox measurement.
- On a match, write the marker. On a mismatch, show "The cached model does not match the published SHA-256 checksum"
  with **"Delete and download again"**. It is offered, not automatic.

**Marker:**
- A small JSON entry in the **same** Cache, `aerotrack-local-models-v1`, under the same-origin synthetic key
  `/__aerotrack/model-integrity/gemma-4-e2b.json`. That URL is never fetched from the network.
- Contents: `{"v":1,"modelId":"gemma-4-e2b","revision":…,"sha256":…,"bytes":…,"verifiedAt":ISO,"method":"download"|"local-verify"}`.
- It is valid only when `revision`, `sha256` and `bytes` equal the current pins **and** the model entry exists. A pin
  change therefore invalidates it automatically.
- "Delete downloaded files" removes both entries. The SW kill switch never touches this cache (Mateo §3d, OD-11).
- It lives beside the bytes it describes, not in `localStorage`, which "Reset demo data" and the business data use.
- Same-origin script could forge the marker. But same-origin script already controls the page, and after §1 no
  third-party script runs on the origin.

**Qwen fallback:** Transformers.js manages its own downloads at a pinned revision without our hash check. This is
accepted as **Low** residual risk: chat only, no proposals (§3). Recorded for Zara's register.

### 3. Gemma-only proposals
- **One guard, one path.** `requireProposalEngine(status, integrity)` (WP5.1, beside `web/src/ai/proposalPrompt.ts`) is
  the only route to the proposal prompt. It passes only when all of these hold:
  - `status.state === 'ready'`
  - `status.modelId === 'gemma-4-e2b'`
  - `status.device === 'webgpu'`
  - `integrity === 'verified'`

  Otherwise it throws `ProposalEngineError` with one of:
  - Qwen or no WebGPU: "Code proposals need Gemma 4 (WebGPU)."
  - Unverified: "Verify the cached Gemma model before creating code proposals (no download needed)."
  - Mismatch: "The cached Gemma model failed its checksum. Delete and download it again."
- **UI.** The propose control is not rendered for viewers or in demo mode. For `super_admin` on Qwen it is disabled,
  with the message as visible text, not colour alone.
- **Tests (WP5.1, WP1.9):**
  1. With Qwen ready, the guard rejects and the engine's `generate` is never called (spy).
  2. Gemma `unverified` → rejected.
  3. Gemma `mismatch` → rejected and not loaded.
  4. Gemma `verified` → messages built.
  5. A static import-graph test: `proposalPrompt.ts` is imported only by the guard module.
  6. Server: an app proposal with a B or C path is refused whatever `generator` says (ADR-0012 §5).
- **Honest limit.** The browser guard is a usability and quality control. A modified client could send any JSON. The
  security boundary is the server: classes A/A+ only, full re-validation at the base SHA, `super_admin` + `aal2`
  approval bound to the content hash (ADR-0012).

## Rationale
- **Self-hosting:** feasible from the code (the loader accepts a same-origin directory and resolves the `.wasm`
  beside the `.js`), honest about size (121 MB deployed, one pair per visitor), and it removes the only third-party
  script on an origin that will hold `super_admin` sessions. It also makes offline Gemma possible (Mateo decision 5).
- **The build-time lock** anchors the runtime to the exact npm tarball the lockfile already pins. I verified this
  today, without trusting a CDN.
- **Unverified-but-usable caches** honour OD-13. Integrity becomes a gate only where it matters (proposals), and the
  local Verify costs seconds, not a 2.34 GB download.
- **In-house SHA-256** adds no supply-chain item. The measured speed is acceptable for a one-time check.

## Consequences
**Positive:**
- Both jsDelivr CSP entries go.
- Model tampering or corruption is detected before proposal use.
- No user is forced to download again.

**Negative:**
- The deploy grows by about 121 MB, and Netlify's large-file behaviour is unverified until the W2 Deploy Preview.
- About 15–20 s of hashing on the first download or Verify.
- A new build step that can fail the build. That is intended.

**Follow-up:**

| Owner | Follow-up |
|---|---|
| WP1.9 (Arjun) | `models.ts`, `download.ts`, `litertEngine.ts`, `compat.ts`, `sha256.ts` + worker, `integrity.ts`, the copy script + lock, tests |
| WP1.7 (Owen) | CSP, headers, the postbuild hook in `web/package.json` scripts |
| WP4.1 (Mateo) | `globIgnores` |
| WP6.1 (Rafael) | Real-browser evidence column |
| Pip, WP6.5 | Update `docs/local-ai-architecture.md`, "Runtime hosting" section, after acceptance |

## Compliance and security notes
- No API key, no paid service, no data leaves the device (ADR-0006). Downloads happen only after consent.
- Zara reviews the CSP change and the lock. The owner runs the real-browser check: changes to engines, CSP or model
  pins need both (local-ai-runtime skill).
- **Residual risks:**
  - The runtime has no SRI (same-origin, mitigated by the lock).
  - Qwen files are unhashed (Low).
  - The marker is forgeable only by same-origin script.
  - Netlify large-file limits are `[NEEDS VERIFICATION]`. The fallback is the pinned CDN with a formal High risk
    acceptance.
