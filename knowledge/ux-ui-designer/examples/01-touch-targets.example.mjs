// Worked example 1 (Wren): flag controls below a 44x44 touch target on mobile (HIG layout guidance; WCAG 2.5.5 AAA is 44x44 CSS px).
import assert from 'node:assert/strict';
const controls = [
  { id: 'nav-hamburger', w: 44, h: 44 }, { id: 'theme-toggle', w: 36, h: 36 },
  { id: 'approve-proposal', w: 120, h: 44 }, { id: 'table-row-menu', w: 24, h: 24 },
];
const tooSmall = controls.filter((c) => c.w < 44 || c.h < 44).map((c) => c.id);
assert.deepEqual(tooSmall, ['theme-toggle', 'table-row-menu']);
console.log('PASS controls needing larger hit areas on mobile:', tooSmall.join(', '));
