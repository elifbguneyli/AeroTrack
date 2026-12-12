---
name: local-ai-runtime
description: "AeroTrack local in-browser AI architecture: Gemma 4 E2B on LiteRT-LM (WebGPU), Qwen2.5-0.5B fallback on Transformers.js, consent-gated downloads, retrieval, prompts, data-query layer, recovery, CSP, and the limits of small models. Use when changing or reviewing anything in web/src/ai or the Agent Console."
---
# Local AI runtime

Architecture: `docs/local-ai-architecture.md`; limits: `docs/research/a2-07-local-ai-code-proposals.md`; ADR-0006.

- Gemma 4 E2B is the primary engine (owner-verified in Chrome: chat and agent generation). The sandbox lacks WebGPU —
  do not treat sandbox failures as evidence about real browsers.
- Qwen2.5-0.5B fallback is for chat only; it must not produce code proposals.
- No API keys, no paid AI services, no conversation data leaves the device. Downloads only after consent.
- Numbers come from deterministic data-queries; the model explains, never computes (figure check stays on).
- Model output is untrusted: parse strictly, render as text, never execute (OWASP LLM05).
- Repository or external text in prompts is quoted data; guardrails are restated after it (LLM01).
- Keep prompts small: E2B long-context retrieval is weak (MRCR 128k 19.1 %); pass excerpts, not whole files.
- Changes to engines, CSP or model pins need Zara's review and a real-browser check by the owner.
