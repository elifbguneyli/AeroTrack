// Worked example 1 (Sable): text contrast on a translucent "glass" surface over the worst-case background.
// WCAG 2.1 relative luminance and contrast ratio; AA needs 4.5:1 for body text. HIG: use the regular (frosted)
// variant where legibility could suffer (https://developer.apple.com/design/human-interface-guidelines/materials, 2026-12-12).
import assert from 'node:assert/strict';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (rgb) => { const [r, g, b] = rgb.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const over = (fg, alpha, bg) => fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha)));

const text = hex('#1d1d1f');
const glassTint = hex('#ffffff');
const worstBackgrounds = ['#000000', '#3a3a3c', '#0b3d91'].map(hex); // dark content scrolling under the bar
const check = (alpha) => Math.min(...worstBackgrounds.map((bg) => ratio(text, over(glassTint, alpha, bg))));

const clear = check(0.35), regular = check(0.78);
assert.ok(clear < 4.5, 'clear glass fails AA over dark content');
assert.ok(regular >= 4.5, 'regular (frosted) glass passes AA');
console.log(`PASS worst-case contrast: clear(0.35)=${clear.toFixed(2)}:1 (fail), regular(0.78)=${regular.toFixed(2)}:1 (AA pass)`);
