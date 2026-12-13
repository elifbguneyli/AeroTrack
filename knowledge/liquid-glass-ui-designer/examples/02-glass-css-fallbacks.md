# Worked example 2 (Sable): navigation-layer glass with accessibility fallbacks (spec, Phase 5/8)

```css
.app-topbar {                         /* navigation layer only — never tables, forms or KPI tiles */
  background: rgb(255 255 255 / 0.78);/* "regular" variant: passes AA in example 01 */
  backdrop-filter: blur(20px) saturate(160%);
  border-bottom: 1px solid rgb(0 0 0 / 0.08);
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .app-topbar { background: var(--surface-1); }
}
@media (prefers-reduced-transparency: reduce) { .app-topbar { background: var(--surface-1); backdrop-filter: none; } }
@media (prefers-contrast: more) { .app-topbar { background: var(--surface-1); border-bottom: 2px solid currentColor; backdrop-filter: none; } }
@media (prefers-reduced-motion: reduce) { .app-topbar * { transition: none; animation: none; } }
```
Mapping to Apple guidance (WWDC25 "Meet Liquid Glass"): Reduce Transparency → frostier/opaque; Increase Contrast →
mostly black/white with a contrasting border; Reduce Motion → effects reduced.
