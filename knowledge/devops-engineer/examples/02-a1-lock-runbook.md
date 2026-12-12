# Worked example 2 (Owen): freeze Assignment 1 before the first A2 merge (owner performs; ADR-0007)
1. Netlify → Deploys → open the published deploy → note commit (expected `2eecc76`) and the permanent deploy URL.
2. "Lock to stop auto publishing" → production stays on this deploy; later builds of `main` are built but not published.
3. Optional: Branches and deploy contexts → add branch deploy for `release/assignment-1`.
4. Verify: open https://aerotrack-mro.netlify.app → deep link refresh, headers (`curl -sI`), AI Experts page loads.
5. Rollback any time: Deploys → choose the A1 deploy → "Publish deploy".
