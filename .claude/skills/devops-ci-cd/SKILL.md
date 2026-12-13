---
name: devops-ci-cd
description: "AeroTrack DevOps conventions: local setup, containers, CI pipeline stages and quality/security gates, environment configuration without secrets, demo deployment and rollback. Use for build, CI/CD, environment or deployment tasks."
---
# DevOps & CI/CD

- One-command local start (e.g., `docker compose up`) with synthetic seed data.
- CI stages: install (locked deps) → lint → type-check → unit → integration → e2e smoke → build → security
  (dependency audit, secret scan, SAST) → artifact. Fail fast; cache dependencies.
- Branch protection: PRs required; CI must be green; no force-push to main.
- Configuration via environment variables; commit only `.env.example` with dummy values; never commit secrets,
  tokens or real hostnames.
- Environments: local, CI, demo. Demo uses synthetic data only and shows the disclaimer.
- Database migrations run automatically and are reversible for the demo or backed up before apply.
- Runbook for deploy and rollback in `docs/devops/runbook.md`; health endpoint; structured JSON logs.
- Deployments and pushes to protected branches only on the user's explicit request.

## Assignment 2 additions (Netlify, functions, secrets)
- Research: `docs/research/a2-04-netlify-deployment.md`; ADR-0007.
- Functions live under the base directory (`web/netlify/functions/`) unless `netlify.toml` sets another directory.
- Env vars: public values with **Builds** scope; secrets with **Functions** scope, production context only.
- Preserve Assignment 1: `release/assignment-1`, tag `v1.0-assignment-1`, lock the published deploy before the first
  A2 merge; rollback = publish the A1 deploy.
- No merges to `main` and no production changes without the owner's explicit approval; no build hooks.
