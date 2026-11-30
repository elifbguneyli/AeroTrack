---
name: agent-handoff-protocol
description: "Standard brief and report formats for handing work between AeroTrack agents and back to the Orchestrator. Use whenever you receive a task, delegate a task, or report results."
---
# Agent handoff protocol

## Task brief (what the Orchestrator or a delegating agent sends)
```
TASK <ID>: <title>
Owner: <agent-name>        Depends on: <task IDs or none>
Goal: <one sentence>
Inputs: <file paths>
Output: <file path(s) and format>
Acceptance criteria: <bullet list, cite FR/BR/NFR IDs>
Constraints: read knowledge/<owner>/ first; follow aviation-compliance-guardrails
```

## Report (what every agent returns)
```
REPORT <ID> — <status: DONE | PARTIAL | BLOCKED>
Summary: <2–4 lines>
Files created/changed: <paths>
Decisions made: <decision — reason>
Assumptions: <tag [ASSUMPTION]>
Open questions (for whom): <question → agent/user>
Risks / guardrail notes: <…>
Suggested next steps: <…>
Knowledge to file: <paths for the Librarian>
```

## Collaboration rules
- Communicate through files in the repo plus the report; never rely on another agent "remembering".
- If you disagree with another agent's deliverable, write the disagreement under Open questions with evidence;
  the Orchestrator resolves it (see task-orchestration).
- Do not silently change another agent's deliverable; propose the change.
