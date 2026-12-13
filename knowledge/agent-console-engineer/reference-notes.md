# Reference notes — Arjun — Agent Console & Local AI Engineer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Owner-verified: Gemma 4 E2B ran in the owner's Chrome (agent chats, generated agent 'Alex'); the sandbox simply lacks WebGPU.
- Gemma 4 E2B: 128K context, LiveCodeBench v6 44.0 %, MRCR v2 128k 19.1 % → small, local edits with short excerpts only.
- Proposal = strict JSON search/replace (≤ 3 edits); the diff is computed by code (examples 01, 02).
- Qwen 0.5B fallback must not propose code.
- Repository text is data (LLM01); outputs are validated and rendered as text (LLM05); the model holds no credential (LLM06).
- Claude Code agent/* branches complement Gemma for larger changes — no paid API (ADR-0006).

## 2026-12-13 (WP1.4): decisions and a corrected example
- **Example 01 rewritten (A2-S-06).** The old allowlist `/^docs\/[\w./-]+\.md$/` accepted `docs/../CLAUDE.md`.
  Paths are now canonicalised per Zara §5: NFC, lower case, no `..` `./` `//` `\` `%`, no leading `/`, and no hidden,
  control, zero-width or bidi characters.
  - The risk classes A/A+/B/C apply. The denylist wins and is matched case-insensitively.
  - `search` must be at least 8 characters and match exactly once.
  - The scans run on the resulting file.
  - Rules: `docs/decisions/ADR-0012-agent-change-pipeline.md`.
- **Write invisible characters in source as `\u` escapes.** The editor tool decoded escapes into literal bidi
  characters once, which is a Trojan Source risk. Check with `grep -nP '[^\x00-\x7F]'`.
- **Shared `.mjs` modules need a `.d.mts`, not a `.d.ts`.** TypeScript 6 with `moduleResolution: bundler` ignores a
  sibling `.d.ts` (TS7016).
- **LiteRT self-hosting is feasible.** The loader accepts a same-origin directory, and the `.wasm` loads beside the
  `.js`. All 4 variants total 121,122,375 bytes. The npm tarball's sha512 equals the lockfile integrity
  (ADR-0014 `[VERIFIED]` 2026-12-13).
- **Pure-JS SHA-256 runs at about 131–149 MiB/s on Node 22 in the sandbox,** about 15–17 s for Gemma. Cached models
  are verified locally and never re-downloaded (ADR-0014).
- **Deploy confirmation** uses `/version.json`: `docs/architecture/version-json-contract.md`.
- **Zara R1 (2026-12-13):** ACCEPT with 8 changes, all applied (`docs/reviews/a2/WP1.4-security-reviewer.md`).
  - Reject needs `aal2`.
  - The client-commit header is a stale-client guard only, never authorization.
  - The tokens.css contrast pairs, including the banner, must be opaque.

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
