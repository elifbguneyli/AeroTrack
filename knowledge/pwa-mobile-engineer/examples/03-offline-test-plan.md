# Worked example 3 (Mateo): offline acceptance test (Playwright, Phase 5)

1. `npm run build && npm run preview`; open `/` in Chromium; wait for `navigator.serviceWorker.ready`.
2. Visit `/procurement` and `/repairs` once (warm caches).
3. `await context.setOffline(true)`; reload `/procurement` → page renders from cache with demo data; 0 console errors.
4. Navigate to `/never-visited-deep-link` → offline fallback page explains what works offline.
5. Open `/ai-experts` → privileged actions show "Requires a connection and super_admin sign-in".
6. `setOffline(false)`; deploy a new build → "New version available" prompt; accepting reloads once.
Evidence: screenshots at 390×844 and 1440×900, results JSON in `web/e2e/results/`.
