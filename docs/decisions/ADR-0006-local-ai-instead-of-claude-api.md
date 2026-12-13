# ADR-0006: Keep the local in-browser AI (Gemma 4) instead of the Claude API — architectural deviation

Status: Accepted by the project owner (2026-12-12) · **Not approved by the instructor** · Deciders: project owner; Viktor (architecture), Arjun (local AI), Zara (security)

## Context
The instructor's written assignment lets students choose any application and requires a working Netlify URL. The
instructor's **detailed guide uses the Claude API** (server-side calls) for the agents and the Agent Console. AeroTrack
already ships a local AI architecture (Gemma 4 E2B on LiteRT-LM/WebGPU, Qwen2.5-0.5B fallback; `docs/local-ai-architecture.md`)
that needs no API key and sends no conversation data off the device. The owner has used Gemma 4 E2B successfully in
Chrome (chat with agents, generated agent "Alex") `[REPORTED — owner]`. The owner does not want a paid Anthropic API.

## Options
1. Follow the guide: Claude API in Netlify Functions (paid key, server secret, data leaves the device).
2. Keep local AI only.
3. **Keep local AI as the primary engine; add Claude Code proposal branches as a complementary, developer-side mechanism** (uses the existing Claude Code login, no API key in the app).

## Decision
Option 3. Gemma 4 E2B is the primary in-app engine for chat and small, constrained code-change proposals. Larger
changes are proposed by the Claude Code subagents as `agent/*` branches; the Agent Console shows their diff and
`super_admin` approval/merge controls. No Anthropic API key is used by the application.

## Consequences
- **This is a deviation from the instructor's detailed guide.** It is documented here and on the How It Works page;
  it must not be described as instructor-approved.
- Positive: no API cost, no AI secret on the server, privacy (prompts stay on the device), offline-capable chat.
- Negative: needs a WebGPU browser and a 2.34 GB one-time download; mobile devices may not run Gemma; small-model
  proposals are limited to small edits (research 07: E2B LiveCodeBench v6 44 %, long-context 19.1 %).
- Quality is secured by the pipeline (strict format, deterministic diff, path allow/denylist, CI, human approval), not by
  the model.
- If the instructor requires the Claude API, an off-by-default server adapter can be added later behind the same
  proposal interface (new ADR, new secret, Zara review).
