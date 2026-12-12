# ADR-0007: Preserve Assignment 1 and deploy Assignment 2 through pull requests

Status: Accepted (D-1, D-5, D-11 approved by the owner 2026-12-12) · Deciders: owner; Owen, Maya, Zara

## Context
Assignment 1 is live at https://aerotrack-mro.netlify.app and has been updated from `main` (owner). From this
session the deployment wiring could not be inspected: GitHub shows no Netlify deployment records or commit statuses,
`main` is unprotected, and the site is not reachable from the sandbox (research 04 §2).

## Decision
1. Git: branch `release/assignment-1` at `2eecc76` (pushed 2026-12-12); annotated tag `v1.0-assignment-1` at the same
   commit (created locally; the owner publishes it on GitHub because this session's git proxy refused tag pushes).
2. Netlify: before the first A2 merge into `main`, the owner locks the currently published deploy ("stop auto
   publishing") and records its permanent deploy URL; optionally enables a branch deploy for `release/assignment-1`.
3. A2 changes reach `main` only through pull requests with required CI, explicit `super_admin` approval for
   agent-originated changes, and controlled merge (D-5). A2 is published to production only after the Phase 9 gate.
4. Rollback = publish the A1 deploy in Netlify.
5. Secrets live only in Netlify (Functions scope, production context) and the Supabase dashboard (D-7, D-8).

## Consequences
The A1 URL stays stable during A2 development. Two owner actions are required (tag on GitHub, deploy lock), listed
in the roadmap Phase 0 gate. Nothing in this ADR changes the production deployment by itself.
