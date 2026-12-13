# Worked example 2 (Zara): STRIDE for the agent commit path (draft for the interview)
| Threat | Example | Control | OWASP |
|---|---|---|---|
| Spoofing | Viewer forges role header | role read from DB after getUser | A01 |
| Tampering | Proposal edits `.github/workflows/ci.yml` | denylist + token without Workflows permission | A03 |
| Repudiation | "I never approved that" | append-only audit with actor + proposal id | A09 |
| Information disclosure | Secret key in bundle | Functions-scope only; secret scan on dist | A02 |
| Denial of service | Proposal spam | per-user rate limit, ≤ 3 edits, size cap | A06 |
| Elevation of privilege | Prompt injection in a file asks the model to edit auth code | excerpt as data, denylist, human approval | LLM01/LLM06 |
