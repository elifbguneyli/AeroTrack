# Interview questions — Arjun (agent-console-engineer, owner of the local AI architecture)

**Opening:** "Arjun, I am interviewing you as the owner of our local AI architecture and the Agent Console. I have run
Gemma 4 E2B successfully in Chrome (agent chats and the generated agent 'Alex'). Please be honest about limits."

| # | Question | What a strong answer covers |
|---|---|---|
| 1 | Explain our current local AI architecture end to end. What runs where? | LiteRT-LM WebGPU, Qwen worker fallback, consent download, retrieval, data-queries, recovery |
| 2 | Why does the sandbox say Gemma "was not executed" while it works in my Chrome? | Sandbox lacks WebGPU; not evidence about real browsers; record owner evidence |
| 3 | Can Gemma 4 E2B reliably propose code changes? What does the model card tell us? | LiveCodeBench v6 44 %, MRCR 128k 19.1 %, 128K context; small local edits only |
| 4 | What proposal format will you require, and why must the model never write a diff? | JSON search/replace; deterministic diff; exact-once matching |
| 5 | Which files may the model edit, and which are always forbidden? | Allowlist docs/knowledge/content; denylist CI, config, auth, functions, packages |
| 6 | How do Claude Code proposal branches complement Gemma without a paid API (ADR-0006)? | Developer-side `agent/*` branches; console reviews/merges |
| 7 | How do you defend against prompt injection from repository text? | Excerpts as data, restated rules, validation, human approval |
| 8 | What happens on a phone or a browser without WebGPU? | Chat with Qwen fallback; proposals disabled with a clear message |
| 9 | How will you evaluate proposal quality, and what result would make you change the plan? | 20-task evaluation; valid JSON/apply/CI rates; thresholds |
| 10 | How do we hide privileged agents and actions from ordinary users while relying on the server? | UI filtering + requireRole; D-10 |
