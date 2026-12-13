# A2 Research 08 — Apple Human Interface Guidelines and Liquid Glass (web adaptation)

Status: Research · Retrieved: 2026-12-12 · Owners: Wren (Apple HIG UX designer), Sable (Liquid Glass UI designer) · Reviewer: Mateo

## 1. Official guidance
| Point | Source |
|---|---|
| Apple platforms have two material types: **Liquid Glass** and standard materials; Liquid Glass presents controls and navigation "without obscuring underlying content" | https://developer.apple.com/design/human-interface-guidelines/materials `[VERIFIED]` |
| **Don't use Liquid Glass in the content layer**; use standard materials for content such as app backgrounds | same `[VERIFIED]` |
| **Use Liquid Glass effects sparingly**; limit to the most important functional elements | same `[VERIFIED]` |
| Clear variant only over visually rich backgrounds; regular variant when legibility could suffer or components hold much text (alerts, sidebars, popovers) | same `[VERIFIED]` |
| Accessibility settings adapt the material: Reduce Transparency makes it frostier, Increase Contrast makes elements mostly black/white with a contrasting border, Reduce Motion lowers effects | WWDC25 "Meet Liquid Glass" https://developer.apple.com/videos/play/wwdc2025/219/ `[VERIFIED]` |
| HIG home (foundations: materials, color, typography, layout, accessibility) | https://developer.apple.com/design/human-interface-guidelines `[VERIFIED]` |

## 2. Web translation rules for AeroTrack `[ASSUMPTION]` (to be validated by Sable and Wren)
- Glass only on chrome: top bar, sidebar/tab bar, floating action areas, sheets. Tables, forms and KPI content stay on
  solid surfaces (content layer rule).
- CSS: `backdrop-filter: blur() saturate()` with a solid fallback (`@supports not (backdrop-filter: …)`).
- `@media (prefers-reduced-transparency: reduce)` → opaque surface; `@media (prefers-contrast: more)` → solid
  surface with a visible border; `@media (prefers-reduced-motion: reduce)` → no animated highlights.
- Text on glass must still meet WCAG 2.1 AA 4.5:1 against the worst-case background (test with the existing
  tokens in `web/src/styles/tokens.css`).
- Status chips keep neutral, guardrail-approved wording (no "airworthy").
- Touch targets ≥ 44×44 pt on mobile (HIG layout guidance) `[NEEDS VERIFICATION]` of the current HIG page wording.

## 3. Scope
Design specs only in this phase. Implementation belongs to Phase 5/8 and must not regress the 76/76 e2e checks.
