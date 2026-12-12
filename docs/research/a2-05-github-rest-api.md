# A2 Research 05 — GitHub REST API for agent change proposals

Status: Research · Retrieved: 2026-12-12 · Owner: Ines (api-integration-engineer) with Arjun (agent-console-engineer) · Reviewer: Zara
Decision context: D-4, D-5, D-7 (token not created yet).

## 1. Endpoints needed (API version 2026-03-10 docs)
| Step | Endpoint | Fine-grained permission | Source |
|---|---|---|---|
| Read file + blob SHA | `GET /repos/{o}/{r}/contents/{path}?ref=` | Contents: read | https://docs.github.com/rest/repos/contents `[VERIFIED]` |
| Read base branch SHA | `GET /repos/{o}/{r}/git/ref/heads/main` | Contents: read | git refs docs `[NEEDS VERIFICATION]` exact page |
| Create branch | `POST /repos/{o}/{r}/git/refs` (`refs/heads/agent/<id>`) | Contents: write | same |
| Write file on branch | `PUT /repos/{o}/{r}/contents/{path}` with `message`, base64 `content`, `branch`, current `sha` | **Contents: write**; editing workflow files additionally needs **Workflows: write** | https://docs.github.com/rest/repos/contents , https://docs.github.com/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens `[VERIFIED]` |
| Open PR | `POST /repos/{o}/{r}/pulls` | Pull requests: write | https://docs.github.com/en/rest/pulls/pulls `[VERIFIED]` |
| Read checks | `GET /repos/{o}/{r}/commits/{sha}/check-runs` | Checks: read `[NEEDS VERIFICATION]` | checks docs |
| Merge PR | `PUT /repos/{o}/{r}/pulls/{n}/merge` | **Contents: write** | https://docs.github.com/en/rest/pulls/pulls `[VERIFIED]` |

Notes from the docs: contents create/update/delete calls must be made **serially** (parallel writes conflict)
`[VERIFIED]`; multi-file atomic commits are possible with the Git Data API (blobs → tree → commit → update ref) `[NEEDS VERIFICATION]` for exact permissions.

## 2. Token design (D-7, approved in principle)
- Fine-grained PAT, **only** repository `elifbguneyli/AeroTrack`, expiry ≤ 90 days.
- Permissions: Contents read/write, Pull requests read/write, Metadata read (implicit), Checks read if used.
  **Do not grant Workflows** → GitHub itself rejects edits under `.github/workflows/`, a server-enforced second line
  behind our path denylist `[VERIFIED]` (permission table above).
- Stored only as a Netlify env var with **Functions** scope, production context (research 04).
- Not created in this phase.

## 3. Pipeline guards (owned by Arjun, reviewed by Zara)
1. Server re-validates: caller is `super_admin` (research 02 §5), proposal status `approved`, paths on allowlist,
   none on denylist, size limits, each search block matches once at the recorded base blob SHA.
2. Branch name `agent/<proposal-id>`; commit message includes the proposal id and the approving user id (no email).
3. Merge only when required checks are green; merge method squash; then Netlify deploys `main` (D-5).
4. Every step writes an `audit_events` row.
