# Local In-Browser AI for the Agent Console — Research and Recommended Architecture

Status: Research complete; **not implemented** · Date: 2026-12-03 · Applies to: AI Experts page (`/ai-experts`)

> **What exists today.** The Agent Console shows the 18 real agents from `.claude/agents/`, their skills, knowledge
> folders and research. A user can select an agent, pick a suggested question and copy either a Claude Code command
> (`claude --agent <id> '<question>'`) or a prompt with context. The console also runs a real WebGPU check.
> **No model runs in the browser and no answers are generated or simulated.** This document recommends how to add a
> local, key-free inference engine in a later version.

Evidence tags follow the project convention: `[VERIFIED]` = read in the cited official source on 2026-12-03,
`[ASSUMPTION]` = our design choice or estimate, `[NEEDS VERIFICATION]` = check before implementation.

## 1. Requirements and constraints

| # | Constraint | Source |
|---|---|---|
| C1 | No personal API keys and no paid cloud AI APIs | User requirement |
| C2 | No fake or simulated AI responses | User requirement |
| C3 | Static hosting on Netlify (no server, no secrets) | ADR-0003, `netlify.toml` |
| C4 | Reuse the existing agent definitions (`.claude/agents/*.md`), skills and knowledge folders | User requirement |
| C5 | Educational guardrails: no airworthiness, customs, export or dangerous-goods determinations | `aviation-compliance-guardrails` skill |
| C6 | Synthetic data only; nothing leaves the browser | CLAUDE.md, threat model |

## 2. Candidate models

| Model | Runtime(s) for the web | Download / memory | Performance evidence | Licence and access |
|---|---|---|---|---|
| **Gemma 4 E2B (instruction-tuned)** | LiteRT-LM Web API (`@litert-lm/core`) with a web-optimised `.litertlm` file `[VERIFIED]`. ONNX build for Transformers.js (`onnx-community/gemma-4-E2B-it-ONNX`, q4/q4f16 variants) `[VERIFIED]` | Web model ≈ **2,341 MB**, GPU memory ≈ **1.8 GB** (LiteRT-LM web benchmark) `[VERIFIED]`. Google lists Q4_0 inference memory 2.9 GB `[VERIFIED]` | MacBook Pro M4 Max, WebGPU: prefill 4,853 tok/s, decode 73 tok/s, time to first token 1.09 s `[VERIFIED]` (high-end hardware; mid-range laptops will be markedly slower `[ASSUMPTION]`) | Apache-2.0 on Hugging Face, not gated `[VERIFIED]` |
| Gemma 4 E4B | Same runtimes `[VERIFIED]` | Q4_0 inference memory 4.5 GB; mobile build 2.5 GB `[VERIFIED]` | Not benchmarked on the web in the sources read | Apache-2.0 `[VERIFIED]` |
| Gemma 4 12B / 26B A4B / 31B | Listed in the LiteRT-LM web model collection `[VERIFIED]` | Far beyond typical browser memory `[ASSUMPTION]` | — | Apache-2.0 |
| Small fallback (e.g., Qwen2.5-0.5B-Instruct, q4) | Transformers.js `text-generation` pipeline on WebGPU, shown in the official v3 docs `[VERIFIED]` | Small (hundreds of MB) `[ASSUMPTION — measure]` | Lower answer quality `[ASSUMPTION]` | Check the model card before use `[NEEDS VERIFICATION]` |
| WebLLM-compiled models (Llama 3, Phi 3, Gemma, Mistral, Qwen) | WebLLM (`@mlc-ai/web-llm`): WebGPU, Web/Service Worker, OpenAI-compatible API, Cache API / IndexedDB / OPFS weight caching `[VERIFIED]` | Varies by model | — | Gemma 4 is not listed in the README model list that was read `[NEEDS VERIFICATION]` |

**Gemma 4 E2B is the best fit.** It is published by Google in a web-optimised build for an official Google runtime,
fits in about 1.8 GB of GPU memory, has a 128K context window `[VERIFIED]` and uses a permissive licence.

## 3. Runtime comparison

| Criterion | LiteRT-LM Web (Google AI Edge) | Transformers.js (Hugging Face) | WebLLM (MLC) |
|---|---|---|---|
| Gemma 4 support | Yes, official web models E2B–31B `[VERIFIED]` | Yes, ONNX community builds `[VERIFIED]` | Not confirmed `[NEEDS VERIFICATION]` |
| Acceleration | WebGPU `[VERIFIED]` | WebGPU or WASM `[VERIFIED]` | WebGPU `[VERIFIED]` |
| Model loading | URL, `hf://` repo URI, Blob/File (IndexedDB, File System Access) or ReadableStream; SHA-256 pinned to a resolved revision `[VERIFIED]` | From the Hugging Face Hub with browser caching `[VERIFIED]` | Prebuilt model ids; Cache API, IndexedDB or OPFS `[VERIFIED]` |
| Self-hosting the WASM runtime | Supported via `loadLiteRtLm('/path/')` `[VERIFIED]` | Bundled with the npm package | Bundled |
| API style | Engine / session | `pipeline()` | OpenAI-compatible chat completions |
| Role in AeroTrack | **Primary** | **Fallback** (smaller models, WASM where WebGPU is missing) | Alternative if its Gemma support matures |

## 4. Browser compatibility (WebGPU, from caniuse.com/webgpu) `[VERIFIED]`

| Browser | Status |
|---|---|
| Chrome / Edge (desktop) | Supported since 113. On Linux, not enabled by default and depends on hardware and drivers |
| Chrome for Android | Supported since 158 |
| Samsung Internet | Supported since 24 |
| Firefox | Partial: on by default on Windows (141+) and on macOS 26+ on Apple Silicon (145+) |
| Safari (macOS) | Partial: on by default only on macOS 26 Tahoe or later |
| Safari on iOS | Supported since 26.0 |

The console's `detectWebGpu()` (`web/src/lib/webgpu.ts`) already reports this per user. It also reads the adapter's
`maxBufferSize` as a rough indicator of memory headroom.

## 5. Netlify compatibility

| Topic | Finding / recommendation |
|---|---|
| Hosting the app | Unchanged: a static Vite build. No server and no secrets needed `[VERIFIED — current deploy]` |
| Hosting the model | **Do not put a 2.3 GB model in the Netlify site.** Load it from the public, ungated Hugging Face repo at a pinned revision. Netlify file-size and bandwidth limits should be checked before choosing self-hosting `[NEEDS VERIFICATION]` |
| Runtime WASM | Self-host the LiteRT-LM WASM under `/litert/` from the build output, so `script-src 'self'` still holds `[ASSUMPTION]` |
| CSP changes (`netlify.toml`) | `connect-src 'self' https://huggingface.co` plus the CDN hosts Hugging Face redirects to (confirm the exact hostnames in the browser network panel) `[NEEDS VERIFICATION]`; `script-src 'self' 'wasm-unsafe-eval'` for WebAssembly compilation; `worker-src 'self' blob:` for the inference worker (currently `'none'`) `[ASSUMPTION — confirm against runtime docs]` |
| Cross-origin isolation | Only needed if the chosen runtime uses multi-threaded WASM (SharedArrayBuffer). It would require COOP `same-origin` (already set) and COEP `require-corp` `[NEEDS VERIFICATION]` |
| Caching | Weights are cached in the browser (Cache API, IndexedDB or OPFS), so the download happens once per device `[VERIFIED for WebLLM / LiteRT-LM loaders]`. Use `navigator.storage.persist()` and check `navigator.storage.estimate()` first |

## 6. Recommended architecture

```mermaid
flowchart LR
  UI[Agent Console UI<br/>/ai-experts] --> CB[Context builder<br/>buildContextBundle - implemented]
  REG[Agent registry - implemented<br/>.claude/agents, skills, knowledge] --> CB
  IDX[Retrieval index - planned<br/>build-time chunks of docs/ and knowledge/] --> CB
  CB --> EI{{LocalLlmEngine interface - planned}}
  EI --> W[Web Worker]
  W --> LR[LiteRT-LM adapter<br/>Gemma 4 E2B web, WebGPU]
  W --> TJ[Transformers.js adapter<br/>small fallback model]
  MM[Model manager - planned<br/>consent, size, quota, progress, cache] --> W
  GPU[detectWebGpu - implemented] --> MM
  W -- streamed tokens --> GR[Guardrail filter - planned<br/>forbidden-wording check, disclaimer] --> UI
```

### Components

1. **Agent registry (implemented).** `web/src/agents/registry.ts` reads `.claude/agents/*.md`, `.claude/skills/*/SKILL.md`
   and `knowledge/*/README.md` at build time. There is one source of truth and no duplicated agents.
2. **Context builder (implemented).** `buildContextBundle()` in `web/src/lib/agentPrompts.ts` combines the persona,
   responsibilities, preloaded skills, knowledge folder and research list. It becomes the system prompt.
3. **Retrieval index (planned).** A Vite build step chunks `docs/01–13`, the v1 deliverables and knowledge-folder
   files into about 500-token passages tagged by source. Keyword (BM25) ranking runs in JS first; Transformers.js
   embeddings can be added later. The top passages go into the prompt with citations. Small models need grounding to
   avoid invented regulatory claims `[ASSUMPTION]`.
4. **`LocalLlmEngine` interface (planned).** It runs inside a Web Worker so the UI never blocks:
   ```ts
   interface LocalLlmEngine {
     id: 'litert-gemma4-e2b' | 'transformersjs-fallback';
     load(onProgress: (loaded: number, total: number) => void, signal: AbortSignal): Promise<void>;
     generate(messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
              opts: { maxTokens: number; temperature: number; signal: AbortSignal },
              onToken: (text: string) => void): Promise<void>;
     unload(): Promise<void>;
   }
   ```
5. **Model manager (planned).** The download is opt-in only. Before downloading, it shows the size (≈ 2.3 GB) and
   the storage, battery and data costs, checks the quota, shows progress, and lets the user cancel or delete the
   cached model from Settings.
6. **Guardrail filter (planned).** Output is checked against the `FORBIDDEN_WORDING` list
   (`web/src/domain/labels.ts`). Every answer carries "AI-generated by a small local model — may be wrong; verify
   against cited sources" plus the FD-1 disclaimer.
7. **"Ask the Whole Team" (planned behaviour).** A small model cannot really run 17 parallel specialists. The
   orchestrator runs sequentially: it builds a short plan, answers from 2–3 relevant personas in turn, then writes a
   consolidated summary. The UI must label this as a single local model playing several roles, not real
   multi-agent execution `[ASSUMPTION]`.
8. **"Create New Agent".** This stays a meta-agent request (Claude Code), because creating agent files means writing
   to the repository, which a browser app cannot and should not do.

### Data flow and privacy
Questions, retrieved passages and answers stay in the browser. The only network traffic is the one-time model and
WASM download from pinned public URLs. There is no telemetry.

## 7. Phased plan (proposed, not started)

| Phase | Scope | Exit criteria |
|---|---|---|
| P1 | Model manager and LiteRT-LM adapter in a worker; CSP update; Gemma 4 E2B opt-in download; streaming chat for a single agent | Works in Chrome/Edge on Windows/macOS; header and CSP check passes after deploy |
| P2 | Build-time retrieval index with citations; guardrail filter; answer labelling | Guardrail scan of 50 scripted questions shows 0 forbidden claims |
| P3 | Transformers.js fallback; "Ask the Whole Team" sequential mode; conversation history kept in session only | Fallback works where LiteRT-LM fails; history clears on reset |
| P4 | Evaluation: latency and memory on 3 device classes; answer-quality review by the domain agents | Documented results; go/no-go |

## 8. Risks

| Risk | Mitigation |
|---|---|
| 2.3 GB download is too heavy for many users or mobile data | Opt-in, size warning, Wi-Fi hint, smaller fallback |
| Insufficient GPU memory or WebGPU missing (Linux, older Safari/Firefox) | `detectWebGpu()` gate and a clear unsupported message; keep the Claude Code path |
| Hallucinated regulatory or domain statements | Retrieval with citations, guardrail filter, prominent disclaimer, domain review (Harald) |
| CSP widening (`wasm-unsafe-eval`, `blob:` workers, external `connect-src`) | Limit to exact hosts; security review (Zara) before release |
| Model or runtime API changes | Pin package and model revisions; adapter interface isolates changes |

## 9. Sources (official documentation, read 2026-12-03)

- Gemma 4 model overview (sizes, memory, context): https://gemma.ai/models/gemma-4/
- Google blog, Gemma 4 release: https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/
- Hugging Face, Gemma 4 announcement: https://huggingface.co/blog/gemma4
- Google AI Edge, LiteRT-LM Web API: https://developers.google.com/edge/litert-lm/js
- Gemma 4 E2B LiteRT-LM model card (web benchmark, sizes, licence): https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm
- Gemma 4 E2B ONNX for Transformers.js: https://huggingface.co/onnx-community/gemma-4-E2B-it-ONNX
- Gemma 4 E2B (Google): https://huggingface.co/google/gemma-4-E2B-it
- Transformers.js WebGPU guide: https://huggingface.co/docs/transformers.js/en/guides/webgpu
- Transformers.js v3 (WebGPU, quantised text generation example): https://huggingface.co/blog/transformersjs-v3
- WebLLM: https://github.com/mlc-ai/web-llm
- WebGPU browser support: https://caniuse.com/webgpu
- MDN WebGPU API: https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API
