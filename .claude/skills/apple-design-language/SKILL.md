---
name: apple-design-language
description: "AeroTrack adaptation of Apple Human Interface Guidelines and Liquid Glass for the web PWA: glass only on navigation/controls, standard surfaces for content, accessibility fallbacks (reduced transparency, increased contrast, reduced motion), contrast and touch targets. Use when designing or reviewing screens, components or visual style."
---
# Apple design language (HIG + Liquid Glass, web adaptation)

Research: `docs/research/a2-08-apple-design-hig-liquid-glass.md`.

- Liquid Glass belongs to the navigation/control layer (top bar, sidebar, tab bar, sheets, floating actions) — never
  the content layer (tables, forms, KPI tiles, charts).
- Use it sparingly; regular (frosted) variant wherever text density is high.
- Fallbacks: `prefers-reduced-transparency` → opaque; `prefers-contrast: more` → solid + border;
  `prefers-reduced-motion` → no animated light effects; `@supports not (backdrop-filter)` → solid.
- WCAG 2.1 AA contrast on worst-case backgrounds; 44×44 touch targets on mobile; focus rings visible on glass.
- Neutral, guardrail-approved wording and the educational disclaimer remain visible.
- Wren (HIG UX) owns flows, IA and interaction; Sable (Liquid Glass UI) owns materials, tokens and visual specs;
  Mateo/Nina implement. Specs before code.
