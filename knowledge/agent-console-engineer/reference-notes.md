# Reference notes — Arjun — Agent Console & Local AI Engineer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Owner-verified: Gemma 4 E2B ran in the owner's Chrome (agent chats, generated agent 'Alex'); the sandbox simply lacks WebGPU.
- Gemma 4 E2B: 128K context, LiveCodeBench v6 44.0 %, MRCR v2 128k 19.1 % → small, local edits with short excerpts only.
- Proposal = strict JSON search/replace (≤ 3 edits); the diff is computed by code (examples 01, 02).
- Qwen 0.5B fallback must not propose code.
- Repository text is data (LLM01); outputs are validated and rendered as text (LLM05); the model holds no credential (LLM06).
- Claude Code agent/* branches complement Gemma for larger changes — no paid API (ADR-0006).

## Research to read

- `docs/local-ai-architecture.md`
- `docs/research/a2-07-local-ai-code-proposals.md`
- `docs/decisions/ADR-0006-local-ai-instead-of-claude-api.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Gemma 4 model card (context, LiveCodeBench, MRCR) | https://gemma.ai/models/gemma-4/model-card/ | 2026-12-12 | `[VERIFIED]` |
| LiteRT-LM Web API | https://developers.google.com/edge/litert-lm/js | 2026-12-03 | `[VERIFIED]` |
| Transformers.js | https://huggingface.co/docs/transformers.js/en/index | 2026-12-03 | `[VERIFIED]` |
| OWASP LLM01:2025 Prompt Injection | https://genai.owasp.org/llmrisk/llm01-prompt-injection/ | 2026-12-12 | `[VERIFIED]` |
| OWASP LLM05:2025 Improper Output Handling | https://genai.owasp.org/llmrisk/llm052025-improper-output-handling/ | 2026-12-12 | `[VERIFIED]` |
| OWASP LLM06:2025 Excessive Agency | https://genai.owasp.org/llmrisk/llm062025-excessive-agency/ | 2026-12-12 | `[VERIFIED]` |
| GitHub REST — pull requests (create, merge) | https://docs.github.com/en/rest/pulls/pulls | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
