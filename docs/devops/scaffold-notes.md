# Scaffold notes (T9) - version deviations

Date: 2026-11-30. Author: Owen (DevOps).

| Item | Requested | Installed | Reason |
|---|---|---|---|
| eslint | 10.16.0 | 9.39.5 (and @eslint/js 9.39.5) | eslint-plugin-jsx-a11y 6.10.2 peer range is `^3 ... ^9`, excludes 10 (architecture section 2 fallback). npm prints a "no longer supported" deprecation warning for 9.39.5; revisit when jsx-a11y supports 10. |
| typescript | 6.0.x | 6.0.3 | typescript-eslint 8.74.0 peer range `>=4.8.4 <6.1.0`; 7.0.2 excluded. |
| @vitejs/plugin-react | latest for Vite 8 | 6.3.0 | peer `vite ^8`. |
| @types/node | not listed | 22.x | needed for tsconfig.node.json (vite.config.ts). |
| tests | - | vitest `globals: true` | lets Testing Library auto-clean up; types via `vitest/globals`. |
| CI | - | adds `npm audit --omit=dev --audit-level=high` | architecture section 14. |
