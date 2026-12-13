# Interview questions — Mateo (pwa-mobile-engineer)

**Opening:** "Mateo, I am interviewing you before we turn AeroTrack into an installable PWA. Please cite MDN/web.dev and
our local AI caching constraints."

| # | Question | What a strong answer covers |
|---|---|---|
| 1 | What exactly makes a web app installable in Chromium today? | Manifest members, 192/512 icons, start_url, display, HTTPS |
| 2 | How does installation differ on iOS/iPadOS? | No beforeinstallprompt; Add to Home Screen guidance; apple-touch-icon |
| 3 | Which resources will the service worker precache, and which will it never touch? | Shell only; not ONNX WASM, models, Supabase, functions, GitHub |
| 4 | What does the user see offline on a page they never opened, and on the Agent Console? | Offline fallback page; privileged actions disabled with explanation |
| 5 | How do we ship updates without breaking a user's unsaved form? | registerType prompt; reload on consent |
| 6 | How will the PWA interact with the 2.34 GB Gemma model cache? | Separate Cache API store; no duplication; delete-model button stays |
| 7 | How do you prove installability and offline behaviour for the submission? | DevTools/Lighthouse screenshots; Playwright offline test |
| 8 | Which mobile layout issues do you expect, and how do Wren's and Sable's specs help? | Touch targets, glass contrast, safe areas |
| 9 | Will the service worker change our CSP or headers? | worker-src 'self' already; manifest-src; caching headers |
| 10 | What are the risks to the live Assignment 1 site, and how do we avoid them? | Locked deploy; SW only in A2 builds; unregister path |
