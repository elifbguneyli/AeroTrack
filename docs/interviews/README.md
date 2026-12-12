# Direct technical interviews with expert agents (Assignment 2, R9)

Status: **Questions prepared — interviews not yet conducted.** The owner conducts every interview personally in a new
Claude Code session and captures screenshots. The AI team did not answer these questions on the owner's behalf.

## How to run an interview in Claude Code on the web (claude.ai/code)

Source: official docs, retrieved 2026-12-12 — [web quickstart](https://code.claude.com/docs/en/web-quickstart)
("Select a repository and branch"), [Claude Code on the web](https://code.claude.com/docs/en/claude-code-on-the-web)
("Subagents defined in your repo's `.claude/agents/` directory load automatically") and
[sub-agents](https://code.claude.com/docs/en/sub-agents) ("Invoke subagents explicitly", `@agent-<name>`).

**Why no merge is needed:** a cloud session clones the repository at the branch you pick. Picking
`claude/laughing-ritchie-ji78ff` gives the session that branch's `.claude/agents/` (23 agents), `.claude/skills/`
(32 skills), `knowledge/` (23 folders) and `docs/`. `main` is not involved.

### A. Open the session (once)
1. Go to https://claude.ai/code and sign in.
2. Below the input box, open the **repository selector** and choose `elifbguneyli/AeroTrack`.
3. In the **branch control next to the repository selector**, change the branch from `main` to
   `claude/laughing-ritchie-ji78ff`.
4. Set the **permission mode** to the mode that asks before edits (not auto-accept), so an interview cannot change files
   without your approval.
5. Send this first message (verification — screenshot it):
   ```text
   Before we start: do not edit, commit or push anything in this session. Run `git branch --show-current`, count the files in .claude/agents, .claude/skills and knowledge, and list the agent names from .claude/agents. Expected: branch claude/laughing-ritchie-ji78ff, 23 agents, 32 skills, 23 knowledge folders.
   ```
   If the count is 18 agents, the session started from `main`: start a new session and change the branch in step 3.

### B. Interview each expert with an @-mention
Type the mention manually at the start of the message (the picker may show files instead of agents while you type
`@agent-…`; the mention still resolves when you send). Each mentioned agent reads its own knowledge folder first
(step 2 of its prompt). Ask one question per message, and start each message with the mention so the answer comes
from that expert:

| Expert | Mention | Opening message (then questions 1–10 from the file) |
|---|---|---|
| Viktor — Software Architect | `@agent-software-architect` | Opening line in [software-architect-questions.md](software-architect-questions.md) |
| Ines — API Integration Engineer | `@agent-api-integration-engineer` | [api-integration-engineer-questions.md](api-integration-engineer-questions.md) |
| Zara — Security Engineer | `@agent-security-reviewer` | [security-engineer-questions.md](security-engineer-questions.md) |
| Mateo — Mobile / PWA Engineer | `@agent-pwa-mobile-engineer` | [pwa-engineer-questions.md](pwa-engineer-questions.md) |
| Arjun — Agent Console & Local AI Engineer | `@agent-agent-console-engineer` | [local-ai-engineer-questions.md](local-ai-engineer-questions.md) |

Example message:
```text
@agent-software-architect Viktor, I am interviewing you before we implement Assignment 2. Answer from the repository as it is today, cite files and ADRs, say when something is an assumption, and do not edit any files. Question 1: Draw the Assignment 2 architecture at context level. Which parts run in the browser, in Netlify Functions, in Supabase and on GitHub?
```
In the transcript the delegation shows as a row with the agent's name (for example
`software-architect(…)`); include that row in the screenshot as proof of which expert answered. A subagent does not
remember earlier mentions, so restate context in a follow-up ("Following your answer to Q1, …").

Optional: one session per expert keeps the screenshots clean. Repeat section A for each.

### C. Afterwards
- Screenshots: `docs/interviews/screenshots/<agent-id>/NN.png`; transcript: `docs/interviews/YYYY-MM-DD-<agent-id>.md`
  (template below). Filing can be done later in this working session; the interview session itself should not push.
- Do not paste credentials or personal data into any session.
- Decisions taken become ADR-0008 … ADR-0012 (Q-5).

### Terminal alternative
`git checkout claude/laughing-ritchie-ji78ff` in a local clone, then `claude --agent <agent-id>` (whole session runs
as that expert) or `@agent-<agent-id>` inside a normal `claude` session.

## Interview set
| Agent | Persona | Question file | Status |
|---|---|---|---|
| software-architect | Viktor | [software-architect-questions.md](software-architect-questions.md) | Not conducted |
| api-integration-engineer | Ines | [api-integration-engineer-questions.md](api-integration-engineer-questions.md) | Not conducted |
| security-reviewer | Zara (Security Engineer) | [security-engineer-questions.md](security-engineer-questions.md) | Not conducted |
| pwa-mobile-engineer | Mateo | [pwa-engineer-questions.md](pwa-engineer-questions.md) | Not conducted |
| agent-console-engineer | Arjun (owner of the local AI architecture) | [local-ai-engineer-questions.md](local-ai-engineer-questions.md) | Not conducted |

## Transcript template
```markdown
# Interview — <Agent name> (<agent-id>) — YYYY-MM-DD
Interviewer: project owner · Session: claude.ai/code, `@agent-<agent-id>` · Branch: claude/laughing-ritchie-ji78ff
| # | Question | Answer summary | Decision / follow-up |
|---|---|---|---|
Screenshots: screenshots/<agent-id>/01.png …
Decisions taken: …
```
