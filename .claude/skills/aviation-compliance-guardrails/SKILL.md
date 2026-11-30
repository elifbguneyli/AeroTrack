---
name: aviation-compliance-guardrails
description: "Non-negotiable regulatory and safety guardrails for AeroTrack (no airworthiness determinations, no issued certificates, neutral status wording, synthetic data, no secrets). Use before writing any requirement, UI text, data, code or document."
---
# Aviation compliance guardrails (blocking)

AeroTrack is an **educational operations-management prototype**, not a certified maintenance, airworthiness,
customs or export-control system. Source: docs/06 §5.

## Must NOT
1. Issue, fill in, or print FAA 8130-3, EASA Form 1 or any certificate as if official.
2. Label anything "airworthy", "serviceable for flight", "eligible for installation", "approved for return to
   service", "conforming" or similar as a **system-derived** status.
3. Present LLP remaining life, usage counters or AD status as authoritative (label: "user-entered, informational").
4. Decide HS codes, duty relief, ECCN/licensing, sanctions clearance or dangerous-goods classification.
5. Use real companies, customers, people, registrations, part/serial numbers, certificates or pricing.
6. Contain credentials, API keys, tokens or real hostnames.

## Must
- Use neutral status wording: **Documents complete**, **Documents missing**, **Data mismatch**, **Quarantine**,
  **Quarantine – suspect**, **Serviceable stock** (inventory status only).
- Show a persistent banner (exact, per domain review FD-1): "Educational prototype — synthetic data only — not a
  certified aviation maintenance or airworthiness system. Not for operational use."
- Mark any regulatory statement needing confirmation as `[NEEDS PROFESSIONAL VERIFICATION]`.
- Watermark seed documents "SYNTHETIC — NOT A REAL CERTIFICATE".

## Quick self-check before handing off
- [ ] No forbidden wording (grep: airworthy|return to service|eligible for installation)
- [ ] Only synthetic identifiers (SYN- part numbers, XX-SYN registrations, example.com emails)
- [ ] No secrets
- [ ] Regulatory claims cite docs/ or an official source
Escalate doubts to the Aviation Domain Expert (Harald). Guardrail violations block acceptance.
