# Reference notes — Nina — Frontend Developer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Only two VITE_ variables are allowed (D-8); never read secrets in the browser.
- Role-aware UI is convenience; the server enforces (example 01).
- Diff view renders text nodes only; never inject model output as HTML (OWASP LLM05).
- Respect reduced transparency/contrast/motion media queries when Sable's glass styles land.
- Keep the 76/76 e2e and 254/254 unit baselines green.

## Research to read

- `docs/research/a2-08-apple-design-hig-liquid-glass.md`
- `docs/research/a2-03-pwa.md`
- `docs/research/a2-02-supabase-auth-google-oauth.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Supabase — password-based auth | https://supabase.com/docs/guides/auth/passwords | 2026-12-12 | `[VERIFIED]` |
| Supabase — Sign in with Google | https://supabase.com/docs/guides/auth/social-sign-in/auth-google | 2026-12-12 | `[VERIFIED]` |
| Apple HIG — Materials (Liquid Glass) | https://developer.apple.com/design/human-interface-guidelines/materials | 2026-12-12 | `[VERIFIED]` |
| OWASP LLM05:2025 Improper Output Handling | https://genai.owasp.org/llmrisk/llm052025-improper-output-handling/ | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
