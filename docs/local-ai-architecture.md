# Local In-Browser AI for the AI Experts Console

Status: **Implemented (v1.1)** · Updated: 2026-12-03 · Page: `/ai-experts` · Code: `web/src/ai/`, `web/src/pages/agentConsole/`

The AI Experts console answers questions with a small language model that runs **entirely on the user's device**:
- no API keys, paid APIs or cloud inference services;
- model files are downloaded once, only after the user agrees, from public Apache-2.0 repositories on Hugging Face;
- conversations never leave the browser.

Evidence tags: `[VERIFIED]` = read in the official source or measured on 2026-12-03; `[ASSUMPTION]` = design
choice or estimate; `[NEEDS VERIFICATION]` = confirm before relying on it.

## 1. Requirements

| # | Requirement | How it is met |
|---|---|---|
| R1 | No API keys, paid APIs or external inference | Inference runs in the page (LiteRT-LM) or a Web Worker (Transformers.js); the only network use is downloading public model and runtime files |
| R2 | Consent before download | "Download and start" stays disabled until the user ticks a checkbox stating the exact download size |
| R3 | Show size, progress, initialisation, compatibility | Model cards show exact sizes; a progress bar shows bytes; the status shows Downloading / Reading from browser storage / Initializing / Ready; the device report shows WebGPU, 16-bit shader support, free storage and device memory |
| R4 | Real, grounded answers per agent | System prompt built from the agent's `.claude/agents/*.md` persona and responsibilities, its skills, BM25-retrieved passages from research, skills and knowledge files, and a live snapshot of the AeroTrack synthetic data |
| R5 | Sources shown | Each answer has a "Sources used" list: agent definition, skills, knowledge folder, `[S#]` passages (file + heading) and data items |
| R6 | Conversation history | Kept per agent in `localStorage` (last 40 messages), sent back to the model (last 6 turns), and clearable |
| R7 | Agent Generator | The model drafts a persona as JSON → the user reviews and edits → approves → it is saved in `localStorage` and can be chatted with immediately |
| R8 | Ask the Whole Team | The orchestrator picks 2–3 relevant specialists → each persona answers in turn → the orchestrator consolidates. The UI states that all personas share one local model |
| R9 | No fake responses | Every answer is model output. When the engine is not running, chat is disabled |

## 2. Models (verified 2026-12-03)

| | **Gemma 4 E2B (primary)** | **Qwen2.5-0.5B-Instruct (fallback)** |
|---|---|---|
| Runtime | Google LiteRT-LM Web API `@litert-lm/core` 0.20.0, WebGPU `[VERIFIED]` | Transformers.js `@huggingface/transformers` 4.3.2 in a Web Worker; WebGPU, or CPU via WASM when no WebGPU `[VERIFIED]` |
| File | `litert-community/gemma-4-E2B-it-litert-lm` @ `2e12bfd8…`, `gemma-4-E2B-it-gpu.litertlm`, the file the model card names for LiteRT-LM.js `[VERIFIED]` | `onnx-community/Qwen2.5-0.5B-Instruct` @ `22942cb7…`: `q4f16` on WebGPU, `q8` on WASM `[VERIFIED]` |
| Download | **2,340,870,772 bytes (2.34 GB)**, SHA-256 `d3cfec6a…afc1` `[VERIFIED]` | **≈ 490 MB** (WebGPU) or **≈ 519 MB** (WASM), including tokenizer `[VERIFIED]` |
| Memory | ≈ 1.8 GB GPU memory (Google web benchmark) `[VERIFIED]` | ≈ 1 GB RAM `[ASSUMPTION]` |
| Speed | 73 tokens/s decode on a MacBook Pro M4 Max (Google) `[VERIFIED]`; slower on typical laptops `[ASSUMPTION]` | See the measured values in docs/test-report.md (CPU/WASM in a headless sandbox) |
| Licence / access | Apache-2.0, not gated `[VERIFIED]` | Apache-2.0 (base model), not gated `[VERIFIED]` |
| Requirement | WebGPU adapter (Chrome/Edge 113+ on Windows/macOS, Chrome Android 158+, Safari iOS 26) `[VERIFIED caniuse]` | Any modern browser with Web Workers and the Cache API |

**Why this fallback.** Gemma 4 E2B needs a WebGPU adapter. Many users lack one: Linux Chrome without the flag, older
Safari and Firefox, and the headless test browser. Qwen2.5-0.5B was chosen over Gemma 3 270M (about 323 MB) because
it is Apache-2.0, where Gemma 3 uses the Gemma terms, and because the Transformers.js documentation uses it as its
text-generation example `[VERIFIED]`. It also follows instructions noticeably better than 270M-parameter models
`[ASSUMPTION]`. It is still a small model: answers are simpler, and generating agent JSON can fail. When it does,
the user sees the failure instead of an invented agent.

**Is Gemma 4 reliably integrated?** It is integrated with the official API (`Engine.create`, conversation `preface`,
`sendMessageStreaming`, `cancel`, `delete`) and the officially named web model file. It **could not be executed in
this project's test sandbox**, because the headless browser has no WebGPU adapter. Real inference was verified with
the fallback model (docs/test-report.md). Run the Gemma path once on a WebGPU laptop before relying on it
`[NEEDS VERIFICATION]`.

**Update 2026-12-12 (owner report):** the project owner has run Gemma 4 E2B successfully in their own Chrome
browser: they chatted with existing agents and generated a new agent ("Alex") with it `[REPORTED]` (owner
observation; no screenshot is filed in the repository yet). The sandbox result above only shows that *this test
environment* lacks WebGPU; it is not evidence that Gemma does not work. Filing a screenshot or short recording as
Assignment 2 evidence would upgrade this to `[VERIFIED]`.

## 3. Architecture (as built)

```mermaid
flowchart LR
  UI[AgentConsolePage<br/>LocalAiPanel · AgentChat · TeamChat · AgentGenerator] --> P[prompts.ts<br/>persona + skills + guardrails + history]
  REG[agents/registry.ts<br/>.claude/agents · skills · knowledge] --> P
  RET[retrieval.ts<br/>BM25 over docs, skills, knowledge - lazy chunk] --> P
  BIZ[businessContext.ts<br/>KPIs, alerts, named PO/RO/SH from the store] --> P
  P --> PROV[LocalAiProvider<br/>consent · status · progress]
  PROV --> G[LiteRtGemmaEngine<br/>WebGPU, main thread]
  PROV --> Q[TransformersQwenEngine → transformers.worker.ts<br/>WebGPU or WASM, Web Worker]
  G --> DL[download.ts<br/>fetch with progress → Cache API → stream]
  DL --> HF[(huggingface.co / *.hf.co)]
  Q --> HF
  G -. WASM runtime .-> CDN[(cdn.jsdelivr.net pinned LiteRT-LM path)]
  PROV --> LS[(localStorage: chats, generated agents)]
```

| File | Role |
|---|---|
| `web/src/ai/models.ts` | Pinned model URLs, revisions, exact sizes, runtime CDN paths |
| `web/src/ai/compat.ts` | Real device checks: WebGPU adapter, `shader-f16`, storage estimate, `deviceMemory`, Cache API, Workers |
| `web/src/ai/download.ts` | Consent-gated download with byte progress into Cache API `aerotrack-local-models-v1`; size check; cached reloads |
| `web/src/ai/litertEngine.ts` | Gemma 4 E2B: `loadLiteRtLm(pinned CDN)`, `Engine.create({model: cached stream})`, one conversation per request with history in `preface`, streaming, cancel |
| `web/src/ai/transformers.worker.ts`, `transformersEngine.ts` | Qwen fallback in a Web Worker; ONNX Runtime WASM **self-hosted** (bundled by Vite from the installed `onnxruntime-web`), single-threaded, no blob scripts; streaming via `TextStreamer`; interruptible |
| `web/src/ai/retrieval.ts` | Markdown chunking and BM25 search over `docs/01–13`, v1 deliverables, `.claude/skills/*/SKILL.md` and `knowledge/**`, boosted for the agent's own research and skills |
| `web/src/ai/prompts.ts` | Agent system prompt, guardrails, `[S#]` source tags, specialist selection, consolidation prompt, generator prompt and JSON parsing |
| `web/src/ai/localStore.ts` | Validated `localStorage` persistence for chats and generated agents; tampered data is ignored |
| `web/src/ai/LocalAiProvider.tsx` | One engine per session: load, cancel, unload, delete downloaded files, generate |

### Runtime hosting
- **ONNX Runtime (fallback): self-hosted.** The worker imports `ort-wasm-simd-threaded.asyncify.{mjs,wasm}` from the
  installed `onnxruntime-web` with Vite `?url` imports, so the files ship in `dist/assets` (about 27 MB) and load from
  `'self'`. This follows security review S-10.
- **LiteRT-LM (Gemma): pinned official CDN.** LiteRT-LM picks one of four WASM variants at runtime (about 120 MB
  together). To keep the Netlify deploy small, and because Netlify's limits for very large static files were not
  confirmed `[NEEDS VERIFICATION]`, it loads from its official default CDN pinned to the installed version
  (`https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.0/wasm/`). A unit test keeps the pin in sync with
  `package-lock.json`.
  - **Residual risk (S-10):** there is no Subresource Integrity check for these dynamically injected scripts.
  - **Mitigation:** an immutable, version-pinned path, plus a CSP limited to that one directory.
  - **Hardening option:** self-host the two variants Gemma needs on WebGPU browsers (`litertlm_wasm_internal.*` and
    `litertlm_wasm_compat_asyncify.*`, about 60 MB).

### Data-query layer (read-only access to application records)
Agents can answer operational questions about individual records, not just headline KPIs. The design keeps numbers
exact and reasons honest:

1. **Selection (local model).** The model receives a fixed menu of query ids (`buildQuerySelectionPrompt`, with a
   few-shot example) and replies with a JSON list. The list is validated against the catalogue: unknown ids or
   filters are dropped, and at most 3 queries are allowed. A deterministic keyword router (`routeByKeywords`) adds
   the obvious queries the model missed. The answer states which queries the model selected and which the router
   added.
2. **Execution (deterministic code).** `web/src/ai/dataQuery.ts` runs on the **current** browser store, so records
   the user created or edited are included. It reuses the domain rules: `isPoOverdue`, `isRoDelayed`, `poTotal` and
   the KPI library.

   | Query | Content |
   |---|---|
   | `open_orders` | Open POs and ROs with status details, documented reason and rule-based suggested action |
   | `overdue_by_supplier` | Overdue POs, delayed ROs and overdue shipments counted per supplier |
   | `delayed_repairs` | ROs past their expected completion date |
   | `outstanding_spend` | Committed, not-yet-received PO value per supplier; drafts reported separately |
   | `purchase_orders`, `repair_orders`, `spare_parts`, `shipments` | Filtered record lists |
   | `suppliers` | Supplier records with performance and open/overdue counts |
   | `alerts` | Current alerts |
   | `record_lookup` | Details of PO-/RO-/SH- numbers mentioned in the question |
3. **Documented vs generated.**
   - "Documented reason" uses only recorded free text: notes, customs-hold reasons, exception notes, and
     cancel/close reasons. When nothing is recorded the cell reads **"Reason not recorded"**.
   - "Status details (from record)" are facts derived from record dates and statuses.
   - "Suggested action (rule-based)" is a fixed rule, labelled as not documented.
   - The model's text appears under **"AI explanation (generated locally; recommendations are not documented
     facts)"**, and its prompt requires a "Recommendations (AI-generated, not documented)" section.
4. **Explanation (local model).** The model receives the row-capped computed results and is told to quote record
   numbers and the given totals, not recompute them, and never to invent reasons. The UI shows the full tables (up
   to 50 rows each), so the tables, not the model text, are authoritative.
5. **Rendering and hygiene.** Answers are rendered by a small safe Markdown renderer (`components/Markdown.tsx`).
   It builds React elements only, with no HTML from model output. Internal team-protocol skills
   (`agent-handoff-protocol`, `task-orchestration`, …) are excluded from retrieval and from the prompt's skill list,
   and `sanitizeAnswer()` removes any REPORT/TASK/handoff lines a model still emits.

## 4. Content Security Policy (`netlify.toml`)

| Directive | Value | Why |
|---|---|---|
| `script-src` | `'self' 'wasm-unsafe-eval'` + the pinned LiteRT-LM jsDelivr path | App code and the self-hosted ONNX Runtime; WebAssembly compilation (not JS eval); the LiteRT-LM loader |
| `connect-src` | `'self' https://huggingface.co https://*.hf.co` + the pinned LiteRT-LM jsDelivr path | Model downloads (Hugging Face redirects to its `*.hf.co` CDN, e.g. `us.aws.cdn.hf.co`) and the LiteRT-LM `.wasm` fetch |
| `worker-src` | `'self'` | The Transformers.js worker bundle (previously `'none'`) |
| others | unchanged | `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'` |

The real-inference browser test applies this exact CSP to every page and worker response and checks for violations.

## 5. Privacy and safety
- No conversation text, question or business data leaves the browser. The test records every request and asserts
  this.
- Model output is rendered as plain React text, never as HTML.
- The guardrails in the system prompt forbid airworthiness, customs, export and dangerous-goods determinations.
  Small models can still be wrong, so every answer shows its sources and the page keeps the educational disclaimer.
- Generated agents and chats are stored unencrypted in `localStorage` on this device. They can be deleted in the
  console, and "Delete downloaded files" removes the cached models.

### Reliability: worker crash and stall recovery
- **Crash detection:** a worker error after loading rejects all pending requests (`EngineCrashedError`), and
  uncaught worker errors are reported to the page.
- **Stall detection:** a 4-minute inactivity watchdog (`INACTIVITY_MS`) catches generations that produce no output.
- **Recovery:** the provider disposes the engine, restarts it from browser storage (no re-download, with the status
  shown in the panel), and retries the request once. A second failure shows a clear error, with no retry loop.
- **Figure check:** `numberCheck.ts` compares every number in AI-written data explanations with the computed data,
  and warns when a figure is not supported by it.

## 6. Limitations
1. Gemma 4 E2B needs WebGPU and was not executed in the sandbox (section 2).
2. The fallback model gives simpler, sometimes generic answers and may fail to produce valid agent JSON.
3. CPU (WASM) inference is slow: tens of seconds per answer. "Ask the Whole Team" makes 3–4 sequential
   generations.
4. Retrieval is keyword-based (BM25), not semantic embeddings. Data questions are limited to the 11 queries in the catalogue; anything else is answered from documents or not at all.
5. Agents created in the browser are not written to `.claude/agents/`. "Copy meta-agent command" hands one to
   Claude Code for that.
6. Headers and CSP can only be confirmed on the deployed Netlify site (`curl -I`).
7. With the 0.5B fallback, AI-written explanations of data are often vague and can contain invented figures. The
   figure check flags those, and the tables are authoritative. Gemma 4 E2B is expected to do better, but this was
   not measured.
8. One CPU/WASM session stalled once after several consecutive generations. It was not reproduced afterwards; a
   real crash or stall is recovered automatically, at the cost of a reload of about 30 seconds.
9. Model-based query selection rarely produced valid JSON with the 0.5B model. The deterministic keyword router
   covered all reference questions, and the answer states which component chose each query.

## 7. Sources (official documentation, read 2026-12-03)
- LiteRT-LM Web API: https://developers.google.com/edge/litert-lm/js
- Gemma 4 E2B LiteRT-LM model card: https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm
- Gemma 4 overview: https://gemma.ai/models/gemma-4/ · Hugging Face Gemma 4 blog: https://huggingface.co/blog/gemma4
- Transformers.js: https://huggingface.co/docs/transformers.js/en/index · WebGPU guide: https://huggingface.co/docs/transformers.js/en/guides/webgpu · v3 text-generation example: https://huggingface.co/blog/transformersjs-v3
- Qwen2.5-0.5B-Instruct ONNX: https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct · base model licence: https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct
- WebLLM (evaluated, not used): https://github.com/mlc-ai/web-llm
- WebGPU support: https://caniuse.com/webgpu · MDN WebGPU API: https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API
