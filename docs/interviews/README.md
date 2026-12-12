# Direct technical interviews with expert agents (Assignment 2, R9)

Status: **Questions prepared — interviews not yet conducted.** The owner conducts every interview personally in a new
Claude Code session and captures screenshots. The AI team did not answer these questions on the owner's behalf.

## How to run an interview
1. Start a fresh session in the repository root on the Assignment 2 working branch.
2. Start the expert as the main agent so the answers come from that persona, for example:
   ```bash
   claude --agent software-architect
   ```
   (Alternatively, in a normal `claude` session: `@agent-software-architect <question>`.)
3. Paste the opening line from the question file, then ask the questions one at a time. Ask follow-ups freely.
4. Capture screenshots of each question and answer (terminal window with the agent name visible).
5. Save the transcript as `docs/interviews/YYYY-MM-DD-<agent>.md` (template below) and screenshots in
   `docs/interviews/screenshots/<agent>/`. Do not paste credentials or personal data into the session.
6. Note the decisions you take from the answers; they become ADR-0008..0011 in Phase 3.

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
Interviewer: project owner · Session: new Claude Code session, `claude --agent <agent-id>` · Branch: <branch>
| # | Question | Answer summary | Decision / follow-up |
|---|---|---|---|
Screenshots: screenshots/<agent-id>/01.png …
Decisions taken: …
```
