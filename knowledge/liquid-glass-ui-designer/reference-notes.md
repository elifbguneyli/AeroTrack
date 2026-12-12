# Reference notes — Sable — Apple Liquid Glass UI Designer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- HIG Materials: two material types (Liquid Glass, standard); no glass in the content layer; use sparingly; clear variant only over rich backgrounds; regular variant for text-heavy components.
- Accessibility adaptations (WWDC25): Reduce Transparency → frostier; Increase Contrast → black/white with border; Reduce Motion → fewer effects.
- Example 01: white glass at 35 % opacity over dark content gives 2.40:1 (fails AA); at 78 % gives 9.96:1 (passes) → specify the regular variant for the top bar.
- Web fallbacks via @supports and prefers-reduced-transparency / prefers-contrast / prefers-reduced-motion (example 02).

## Research to read

- `docs/research/a2-08-apple-design-hig-liquid-glass.md`
- `docs/design/ui-design-spec.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Apple HIG — Materials (Liquid Glass) | https://developer.apple.com/design/human-interface-guidelines/materials | 2026-12-12 | `[VERIFIED]` |
| Apple Human Interface Guidelines | https://developer.apple.com/design/human-interface-guidelines | 2026-12-12 | `[VERIFIED]` |
| WWDC25 — Meet Liquid Glass (accessibility adaptations) | https://developer.apple.com/videos/play/wwdc2025/219/ | 2026-12-12 | `[VERIFIED]` |
| W3C WCAG 2.1 | https://www.w3.org/TR/WCAG21/ | standard reference (not re-read this session) | `[INDUSTRY PRACTICE]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.
