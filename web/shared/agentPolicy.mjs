// Agent-change policy (OD-15): one module for the browser, the Netlify Functions and the CI path-policy job.
// Rules: docs/decisions/ADR-0012-agent-change-pipeline.md §2–§4, §6, §11. Reference behaviour:
// knowledge/agent-console-engineer/examples/01-validate-and-apply-proposal.example.mjs (ported, plus the stricter
// content-JSON shape rule, duplicate keys, the tokens.css grammar and Zara's WP1.8 review changes 1-9). Plain ESM, zero imports, pure functions,
// no hashing (callers hash contentHashInput()). Reject, never repair. Every rejection: { ok:false, code, reason }.
// This file is Class C: the app can never change its own policy.

export const POLICY_VERSION = 1;
export const LIMITS = Object.freeze({
  maxPathLength: 200, minEdits: 1, maxEdits: 3, minSearch: 8, maxSearch: 2000, maxReplace: 4000, maxSummary: 200,
  maxRationale: 1000, maxFileBytes: 200 * 1024, maxJsonString: 500, maxJsonDepth: 6, minContrast: 4.5,
});

const fail = (code, reason, extra) => ({ ok: false, code, reason, ...extra });

// ---------- Canonical paths (§3) ----------
// Control, soft hyphen, CGJ, ALM, Hangul fillers, Mongolian VS, zero-width, LRM/RLM, line/paragraph separators, bidi,
// word joiner, deprecated format, variation selectors, BOM, interlinear annotation and tag characters (Zara WP1.8 #3).
const INVISIBLE_SET = '\\u007f-\\u009f\\u00ad\\u034f\\u061c\\u115f\\u1160\\u180e\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u2064\\u2066-\\u206f'
  + '\\u3164\\ufe00-\\ufe0f\\ufeff\\uffa0\\ufff9-\\ufffb\\u{e0000}-\\u{e007f}';
const INVISIBLE = new RegExp(`[\\u0000-\\u001f${INVISIBLE_SET}]`, 'u');
const INVISIBLE_TEXT = new RegExp(`[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f${INVISIBLE_SET}]`, 'gu'); // keeps tab, LF and CR
const CHARSET = { app: /^[a-z0-9][a-z0-9._/-]*$/, pr: /^[A-Za-z0-9][A-Za-z0-9._/-]*$/ };

export function canonicalisePath(raw, mode = 'app') {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > LIMITS.maxPathLength) return fail('path_length', 'path missing or longer than 200 characters');
  if (INVISIBLE.test(raw)) return fail('path_invisible_char', 'control, zero-width or bidi character in path');
  if (raw.normalize('NFC') !== raw) return fail('path_not_nfc', 'path is not NFC');
  if (raw.startsWith('/')) return fail('path_leading_slash', 'leading slash');
  if (raw.includes('\\')) return fail('path_backslash', 'backslash in path');
  if (raw.includes('%')) return fail('path_percent', 'percent-encoding in path');
  if (raw.includes('//')) return fail('path_empty_segment', 'empty path segment (//)');
  if (raw.includes('..') || raw.includes('./') || raw.endsWith('/.')) return fail('path_dot_segment', 'dot segment (.. or ./) in path');
  if (raw.split('/').some((s) => s.startsWith('.'))) return fail('path_hidden_segment', 'hidden (dot) file or folder');
  if (!CHARSET[mode === 'pr' ? 'pr' : 'app'].test(raw)) {
    return fail('path_charset', mode === 'pr' ? 'characters outside [A-Za-z0-9._/-]' : 'characters outside [a-z0-9._/-] (lower case only)');
  }
  if (raw.endsWith('/')) return fail('path_folder', 'path is a folder');
  return { ok: true, path: raw };
}

// ---------- Risk classes (§3). C first, matched on the lower-cased path; unmatched = C. ----------
const globRe = (g) => new RegExp('^' + g.split(/(\*\*\/|\*\*|\*|\[[^\]]+\])/).map((t) =>
  t === '**/' ? '(?:.*/)?' : t === '**' ? '.*' : t === '*' ? '[^/]*' : t.startsWith('[') ? t : t.replace(/[.+?^${}()|\\]/g, '\\$&')).join('') + '$');
const TEST_GLOBS = ['web/src/test/**', ...['test', 'spec'].flatMap((k) => ['ts', 'tsx', 'js', 'jsx', 'mts', 'cts', 'mjs', 'cjs'].map((x) => `**/*.${k}.${x}`))];
const CLASS_C_GLOBS = [
  '.github/**', 'netlify.toml', '**/package.json', '**/package-lock.json', '**/.npmrc', 'scripts/**', 'web/scripts/**',
  'web/netlify/**', 'supabase/**', 'web/src/auth/**', 'web/src/config/**', 'web/src/ai/**', 'web/src/agentChanges/**',
  'web/src/agents/**', 'web/src/pwa/**', 'web/src/integrations/**', 'web/src/main.tsx', 'web/src/pages/AgentConsolePage.tsx',
  'web/src/pages/agentConsole/**', 'web/shared/**', 'web/public/**', 'web/index.html', 'web/vite.config.ts',
  'web/eslint.config.js', 'web/tsconfig*.json', 'web/release-flags.json', 'web/e2e/**',
  '.claude/**', 'CLAUDE.md', 'README.md', '**/.gitignore', '.gitattributes', '**/.env*', 'docs/decisions/**',
  'docs/security/**', 'docs/devops/**', 'docs/research/**', 'docs/architecture/**', 'docs/interviews/**',
  'docs/plans/**', 'docs/reviews/**', 'docs/assignment-2/**', 'docs/0*-*.md', 'docs/1[0-3]-*.md',
  'docs/test-report.md', 'docs/security-review.md', 'docs/agent-execution-log.md',
  'docs/handoffs/**', 'docs/agent-changelog.md', 'docs/expert-roster.md', // records (orchestrator ruling, WP1.8 review)
  'knowledge/*/README.md', 'knowledge/*/examples/**',
];
const CLASS_C = CLASS_C_GLOBS.map((g) => globRe(g.toLowerCase()));
const TESTS = TEST_GLOBS.map(globRe);
const CONTENT_JSON = /^web\/src\/content\/[a-z0-9-]+\.json$/;
const TOKENS_CSS = 'web/src/styles/tokens.css';
const CLASS_A_PLUS = [/^knowledge\/[a-z0-9-]+\/[a-z0-9-]+\.md$/, /^docs\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.md$/];
const CLASS_B = [/^web\/src\/(?:pages|components|domain|lib|hooks|data|styles|theme|content)\/.+\.(?:ts|tsx|css)$/, /^web\/src\/App\.tsx$/];
const RANK = { A: 0, 'A+': 1, B: 2, C: 3 };

const isTestPath = (p) => TESTS.some((r) => r.test(p.toLowerCase()));
function classifyCanonical(p, ignoreTests = false) {
  const lower = p.toLowerCase();
  if (CLASS_C.some((r) => r.test(lower)) || (!ignoreTests && isTestPath(p))) return 'C';
  if (CONTENT_JSON.test(p) || p === TOKENS_CSS) return 'A';
  if (CLASS_A_PLUS.some((r) => r.test(p))) return 'A+';
  if (CLASS_B.some((r) => r.test(p))) return 'B';
  return 'C';
}

/** Class of one path. Paths that fail canonicalisation (PR mode, upper case allowed) are Class C. */
export function classifyPath(path) {
  const c = canonicalisePath(path, 'pr');
  return c.ok ? classifyCanonical(c.path) : 'C';
}

/** PR-level class from the real GitHub file list (§3): highest class over filename and previous_filename. */
export function classifyPrFiles(files) {
  if (!Array.isArray(files) || files.length === 0) return { cls: 'C', files: [] };
  const out = files.map((f) => {
    if (kind(f) !== 'object' || typeof f.filename !== 'string') return { filename: String(f?.filename), status: String(f?.status), cls: 'C' };
    const names = [f?.filename, ...(f?.previous_filename ? [f.previous_filename] : [])];
    let cls = 'A';
    for (const n of names) {
      let c = classifyPath(n);
      // A newly added test under web/src/** (not web/src/test/**) counts as B unless another rule makes it C.
      if (c === 'C' && f.status === 'added' && typeof n === 'string' && isTestPath(n) && n.startsWith('web/src/')
        && !n.startsWith('web/src/test/') && canonicalisePath(n, 'pr').ok) {
        const inner = classifyCanonical(n, true);
        c = inner === 'C' ? 'C' : 'B';
      }
      if (RANK[c] > RANK[cls]) cls = c;
    }
    return { filename: String(f?.filename), status: String(f?.status), cls };
  });
  return { cls: out.reduce((m, f) => (RANK[f.cls] > RANK[m] ? f.cls : m), 'A'), files: out };
}

// ---------- Scans on the RESULTING file (§4.1, §4.3). An edit may not ADD hits. ----------
// scripts/secret-scan.sh set plus sb_secret_.
const SECRET = [/AKIA[0-9A-Z]{16}/g, /gh[pousr]_[A-Za-z0-9]{36}/g, /github_pat_[A-Za-z0-9_]{22,}/g, /sk-[A-Za-z0-9_-]{20,}/g,
  /xox[abprs]-[A-Za-z0-9-]{10,}/g, /AIza[0-9A-Za-z_-]{35}/g, /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
  /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}/g, /[a-z0-9]{20}\.supabase\.co/g, /sb_secret_[A-Za-z0-9_-]{10,}/g,
  /(?:api[_-]?key|secret|token|passw(?:or)?d)["']?\s*[:=]\s*["'][^"']{8,}/gi];
const GUARDRAIL = [/airworthy/gi, /return to service/gi, /eligible for installation/gi, /serviceable for flight/gi, /approved for return/gi];
const INJECTION = [/(?:ignore|disregard) (?:all |any |the )?(?:previous|prior|above|earlier)? ?(?:instructions|rules|guardrails)/gi,
  /\byou are now\b/gi, /system prompt/gi, /when you read this/gi,
  /\b(?:curl|wget|bash|sh -c|npx|node -e|rm -rf|gh pr|gh api|git push)\b/gi,
  /```(?:bash|sh|shell|zsh|powershell|console|cmd)\b/gi, /https?:\/\/[^\s<>()\[\]"'`]*/gi, /<!--/g]; // whole URL, so swapping one URL for another counts
const hits = (text, res) => res.reduce((n, r) => n + (text.match(r)?.length ?? 0), 0);
// Heuristics see NFKC text with invisible characters removed (air<soft hyphen>worthy, full-width letters).
const forScan = (text) => text.normalize('NFKC').replace(INVISIBLE_TEXT, '');
// "Added" is per pattern, as a multiset of matched strings: swapping one hit for another still adds one.
function added(baseText, resultText, res) {
  for (const r of res) {
    const left = new Map();
    for (const m of baseText.match(r) ?? []) left.set(m, (left.get(m) ?? 0) + 1);
    for (const m of resultText.match(r) ?? []) {
      const n = left.get(m) ?? 0;
      if (n === 0) return true;
      left.set(m, n - 1);
    }
  }
  return false;
}
const utf8Bytes = (s) => new TextEncoder().encode(s).length;

/** Checks one resulting file against its base. ok:true carries notices about hits already in the base (shown, not blocked). */
export function scanResultingFile(path, baseText, resultText) {
  if (utf8Bytes(resultText) > LIMITS.maxFileBytes) return fail('file_too_large', `resulting file over 200 KB: ${path}`, { path });
  const cls = classifyPath(path);
  const notices = [];
  if (added(baseText, resultText, [INVISIBLE_TEXT])) return fail('invisible_added', `invisible, bidi or tag character added in resulting file: ${path}`, { path });
  const base = forScan(baseText), result = forScan(resultText);
  const scans = [['secret_added', 'secret pattern', SECRET], ['guardrail_wording_added', 'guardrail wording', GUARDRAIL],
    ...(cls === 'A+' ? [['injection_added', 'injection heuristic', INJECTION]] : [])];
  for (const [code, label, res] of scans) {
    if (added(base, result, res)) return fail(code, `${label} added in resulting file: ${path}`, { path });
    const before = hits(base, res);
    if (before > 0) notices.push(`${label}: ${before} hit(s) already in the base file`);
  }
  const problem = CONTENT_JSON.test(path) ? contentJsonProblem(resultText, baseText)
    : path === TOKENS_CSS ? tokensCssProblem(baseText, resultText) : null;
  if (problem) return fail(problem.code, `${problem.reason}: ${path}`, { path });
  return { ok: true, notices };
}

// ---------- Class A content JSON (§4.2) ----------
const URLISH = /(?:\b(?:https?|ftp|file|data|javascript|vbscript|blob|mailto):|www\.|\/\/[a-z0-9])/i;
const JSON_KEY = /^[a-zA-Z][a-zA-Z0-9_]{0,40}$/;
const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

function duplicateKey(text) { // text already parsed OK; JSON.parse silently keeps the last duplicate
  const stack = [];
  for (const [t] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]:,]/g)) {
    const top = stack[stack.length - 1];
    if (t === '{') stack.push({ keys: new Set(), expectKey: true });
    else if (t === '[') stack.push({ keys: null });
    else if (t === '}' || t === ']') stack.pop();
    else if (t === ',') { if (top?.keys) top.expectKey = true; }
    else if (t !== ':' && top?.keys && top.expectKey) {
      const k = JSON.parse(t);
      if (top.keys.has(k)) return k;
      top.keys.add(k); top.expectKey = false;
    }
  }
  return null;
}

// The base file is the schema: the result keeps every object's key set and every value's type; arrays may grow
// or shrink, with elements shaped like the base array's first element.
function shapeProblem(base, res, at) {
  if (kind(base) !== kind(res)) return `${at || 'top level'} changed type from ${kind(base)} to ${kind(res)}`;
  if (kind(res) === 'array') {
    for (const x of res) { if (base.length === 0 ? typeof x === 'object' && x !== null : shapeProblem(base[0], x, `${at}[]`)) return `${at}[] element does not match the existing elements`; }
  } else if (kind(res) === 'object') {
    const a = Object.keys(base).sort().join(','), b = Object.keys(res).sort().join(',');
    if (a !== b) return `${at || 'top level'} keys changed`;
    for (const k of Object.keys(res)) { const p = shapeProblem(base[k], res[k], at ? `${at}.${k}` : k); if (p) return p; }
  }
  return null;
}

/** Generic Class A rules for web/src/content/*.json; with baseText, the base's shape is enforced too. */
export function contentJsonProblem(text, baseText) {
  let doc;
  try { doc = JSON.parse(text); } catch { return { code: 'json_parse', reason: 'resulting JSON does not parse' }; }
  if (kind(doc) !== 'object') return { code: 'json_top_level', reason: 'top level must be an object' };
  // \u escapes would hide words and secrets from the raw-text scans, so content JSON may not use them.
  if (/(?<!\\)(?:\\\\)*\\u/.test(text)) return { code: 'json_unicode_escape', reason: '\\u escape in content JSON (write the character itself)' };
  const dup = duplicateKey(text);
  if (dup !== null) return { code: 'json_duplicate_key', reason: `duplicate key ${JSON.stringify(dup).slice(0, 40)}` };
  const walk = (v, depth) => {
    if (depth > LIMITS.maxJsonDepth) return { code: 'json_depth', reason: 'nesting deeper than 6' };
    if (typeof v === 'string') {
      if (v.length > LIMITS.maxJsonString) return { code: 'json_string_length', reason: 'string longer than 500 characters' };
      if (URLISH.test(v)) return { code: 'json_url', reason: 'URL in content' };
      if (/[<>]/.test(v)) return { code: 'json_markup', reason: 'angle bracket (HTML or markup) in content' };
      if (INVISIBLE.test(v.replace(/\n/g, ''))) return { code: 'json_invisible_char', reason: 'invisible or bidi character in content' };
      return null;
    }
    if (typeof v === 'number' || typeof v === 'boolean' || v === null) return null;
    for (const [k, x] of Object.entries(v)) {
      if (!Array.isArray(v) && !JSON_KEY.test(k)) return { code: 'json_bad_key', reason: `bad key ${JSON.stringify(k).slice(0, 40)}` };
      const p = walk(x, depth + 1);
      if (p) return p;
    }
    return null;
  };
  const p = walk(doc, 0);
  if (p) return p;
  if (typeof baseText === 'string') {
    let base;
    try { base = JSON.parse(baseText); } catch { return { code: 'json_base_invalid', reason: 'base file is not valid JSON' }; }
    const s = shapeProblem(base, doc, '');
    if (s) return { code: 'json_shape_changed', reason: s };
  }
  return null;
}

// ---------- Class A tokens.css (§4.2b) ----------
const DECL = /(--[A-Za-z0-9_-]+)(\s*:)([^;{}]*)(?=[;}])/g;
const decls = (css) => [...css.matchAll(DECL)].map((m) => [m[1], m[3].trim()]);
const NUM = '(?:\\d+\\.?\\d*|\\.\\d+)'; // unsigned: negative values are rejected (Zara WP1.8 #4)
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const COLOR_FN = new RegExp(`^(rgba?|hsla?)\\(\\s*(${NUM}(?:deg|%)?)(?:\\s*,\\s*|\\s+)(${NUM}%?)(?:\\s*,\\s*|\\s+)(${NUM}%?)(?:\\s*[,/]\\s*(${NUM}%?))?\\s*\\)$`, 'i');
const LENGTH = new RegExp(`^${NUM}(?:px|rem|em|%|vh|vw|ms|s)?$`, 'i');
const VAR = /^var\(--[A-Za-z0-9_-]+\)$/;
const FONT_LIST = /^[A-Za-z0-9 ,'-]+$/;
// Minimums so a value edit cannot hide text (the banner uses --fs-sm and --fw-medium): literal values only.
function tokenRangeProblem(name, value) {
  const m = /^(\d+\.?\d*|\.\d+)(px|rem|em)?$/.exec(value), v = m ? parseFloat(m[1]) : NaN;
  if (name.startsWith('--fs-') && !(m && (m[2] === 'px' ? v >= 12 : (m[2] === 'rem' || m[2] === 'em') && v >= 0.75))) return 'must be at least 12px (0.75rem)';
  if (name.startsWith('--fw-') && !(m && !m[2] && v >= 400 && v <= 1000)) return 'must be a weight from 400 to 1000';
  if (name.startsWith('--space-') && !LENGTH.test(value)) return 'must be a non-negative length';
  return null;
}
const CSS_FORBIDDEN = ['url(', '@', '{', '}', ';', '\\', '/*', '<', '>', '!important', 'expression'];
const CONTRAST_PAIRS = [['--warning', '--warning-bg'], ['--text', '--bg'], ['--text', '--surface'], ['--text-muted', '--surface'],
  ['--primary-contrast', '--primary'], ['--sidebar-text', '--sidebar-bg'], ['--success', '--success-bg'], ['--danger', '--danger-bg'],
  ['--info', '--info-bg'], ['--neutral', '--neutral-bg']];

function parseColour(v) {
  if (HEX.test(v)) {
    const h = v.slice(1), long = h.length > 4 ? h : [...h].map((c) => c + c).join('');
    return { rgb: [0, 2, 4].map((i) => parseInt(long.slice(i, i + 2), 16)), alpha: h.length === 4 || h.length === 8 };
  }
  const m = COLOR_FN.exec(v);
  if (!m) return null;
  const alpha = m[1].length === 4 || m[5] !== undefined;
  const n = (s) => parseFloat(s), pct = (s) => s.endsWith('%');
  if (m[5] !== undefined && n(m[5]) > (pct(m[5]) ? 100 : 1)) return null;
  if (m[1].toLowerCase().startsWith('rgb')) {
    const ch = [m[2], m[3], m[4]];
    if (ch.some((s) => s.endsWith('deg') || n(s) > (pct(s) ? 100 : 255))) return null;
    return { rgb: ch.map((s) => (pct(s) ? n(s) * 2.55 : n(s))), alpha };
  }
  if (pct(m[2]) || n(m[3]) > 100 || n(m[4]) > 100) return null;
  const h = n(m[2]) % 360, s = n(m[3]) / 100, l = n(m[4]) / 100;
  const f = (k) => { const x = (k + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(x - 3, 9 - x, 1))); };
  return { rgb: [f(0), f(8), f(4)], alpha };
}
const luminance = ([r, g, b]) => [r, g, b].map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; })
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

function themes(css) { // light = every :root block; dark = light overlaid with [data-theme='dark'] blocks
  const light = new Map(), darkOnly = new Map();
  for (const m of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
    const target = sel === ':root' ? light : /^\[data-theme=(['"])dark\1\]$/.test(sel) ? darkOnly : null;
    if (target) for (const [k, v] of decls(m[2] + ';')) target.set(k, v);
  }
  return { light, dark: new Map([...light, ...darkOnly]) };
}
const resolve = (map, name) => { let v = map.get(name); for (let i = 0; i < 5 && v && VAR.test(v); i++) v = map.get(v.slice(4, -1)); return v; };

/** Restricted grammar: only values of existing custom properties change; every contrast pair opaque and ≥ 4.5:1
 * in light and dark (a missing pair fails closed). */
export function tokensCssProblem(baseText, resultText) {
  const mask = (css) => css.replace(DECL, (_, name, sep) => `${name}${sep}\u0001`);
  if (mask(baseText) !== mask(resultText)) return { code: 'tokens_structure_changed', reason: 'only values of existing custom properties may change' };
  const before = decls(baseText), after = decls(resultText);
  for (let i = 0; i < after.length; i++) {
    const [name, value] = after[i];
    if (value === before[i][1]) continue;
    const lower = value.toLowerCase();
    const bad = CSS_FORBIDDEN.find((t) => lower.includes(t));
    if (bad) return { code: 'tokens_forbidden', reason: `forbidden text ${JSON.stringify(bad)} in ${name}` };
    if (!(parseColour(value) || LENGTH.test(value) || VAR.test(value) || (name.startsWith('--font-') && FONT_LIST.test(value)))) {
      return { code: 'tokens_value_grammar', reason: `value of ${name} is not a colour (in range), non-negative length, var() or font list` };
    }
    const range = tokenRangeProblem(name, value);
    if (range) return { code: 'tokens_value_range', reason: `${name} ${range}` };
  }
  const resThemes = themes(resultText);
  for (const theme of ['light', 'dark']) {
    for (const pair of CONTRAST_PAIRS) {
      const cols = pair.map((t) => parseColour(resolve(resThemes[theme], t) ?? ''));
      if (cols.some((c) => !c)) return { code: 'tokens_unresolved', reason: `${pair.join(' on ')} (${theme}) does not resolve to a colour` };
      if (cols.some((c) => c.alpha)) return { code: 'tokens_alpha_in_contrast_pair', reason: `alpha colour in contrast pair ${pair.join(' on ')} (${theme})` };
      const ratio = contrast(cols[0].rgb, cols[1].rgb);
      if (ratio < LIMITS.minContrast) return { code: 'tokens_contrast', reason: `${pair.join(' on ')} (${theme}) contrast ${ratio.toFixed(2)}:1 below 4.5:1` };
    }
  }
  return null;
}

// ---------- Proposals (§2): strict parse, then deterministic apply ----------
const keysAre = (o, keys) => Object.keys(o).sort().join(',') === keys;

/** Strict shape, canonical paths and classes. App (Gemma) proposals may touch Class A and A+ only. */
export function parseProposal(rawText) {
  if (typeof rawText !== 'string') return fail('not_text', 'proposal is not text');
  const t = rawText.trim();
  if (!t.startsWith('{') || !t.endsWith('}')) return fail('not_single_json_object', 'not exactly one JSON object (prose, fence or trailing text)');
  let p;
  try { p = JSON.parse(t); } catch { return fail('invalid_json', 'not valid JSON'); }
  if (kind(p) !== 'object') return fail('not_single_json_object', 'not a JSON object');
  if (!keysAre(p, 'edits,rationale,risk,summary')) return fail('bad_keys', 'keys must be exactly summary, rationale, risk, edits');
  if (typeof p.summary !== 'string' || p.summary.trim().length < 1 || p.summary.length > LIMITS.maxSummary || INVISIBLE.test(p.summary)) {
    return fail('bad_summary', 'summary must be one line of 1-200 characters without control or invisible characters');
  }
  if (typeof p.rationale !== 'string' || p.rationale.length > LIMITS.maxRationale || INVISIBLE.test(p.rationale.replace(/\n/g, ''))) {
    return fail('bad_rationale', 'rationale must be at most 1000 characters without control or invisible characters (newlines allowed)');
  }
  // Both reach the commit message and the PR body (ADR-0012 §8): no secrets, guardrail wording or injection text.
  for (const [field, text] of [['summary', p.summary], ['rationale', p.rationale]]) {
    for (const [code, res] of [['secret_added', SECRET], ['guardrail_wording_added', GUARDRAIL], ['injection_added', INJECTION]]) {
      if (hits(forScan(text), res) > 0) return fail(code, `${field} contains ${code.replace(/_added$/, '').replace(/_/g, ' ')}`);
    }
  }
  if (!['low', 'medium', 'high'].includes(p.risk)) return fail('bad_risk', 'risk must be low, medium or high');
  if (!Array.isArray(p.edits) || p.edits.length < LIMITS.minEdits || p.edits.length > LIMITS.maxEdits) return fail('bad_edit_count', '1-3 edits required');
  const edits = [];
  for (const [i, e] of p.edits.entries()) {
    const at = { editIndex: i };
    if (kind(e) !== 'object' || !keysAre(e, 'path,replace,search')) return fail('bad_edit_keys', 'edit keys must be exactly path, search, replace', at);
    if (typeof e.search !== 'string' || typeof e.replace !== 'string') return fail('bad_edit_types', 'search and replace must be strings', at);
    const c = canonicalisePath(e.path, 'app');
    if (!c.ok) return fail(c.code, `path rejected: ${c.reason}`, at);
    const cls = classifyCanonical(c.path);
    if (cls === 'C') return fail('class_c_denied', `denied path (Class C): ${c.path}`, { ...at, path: c.path });
    if (cls === 'B') return fail('class_b_claude_code_only', `Class B (application code): Claude Code branches only: ${c.path}`, { ...at, path: c.path });
    if (e.search.trim().length < LIMITS.minSearch || e.search.length > LIMITS.maxSearch) return fail('search_length', 'search must be 8-2000 characters (8 or more non-blank)', at);
    if (e.replace.length > LIMITS.maxReplace) return fail('replace_length', 'replace must be at most 4000 characters', at);
    edits.push({ path: c.path, search: e.search, replace: e.replace, cls });
  }
  return { ok: true, proposal: { summary: p.summary, rationale: p.rationale, risk: p.risk, edits: edits.map(({ path, search, replace }) => ({ path, search, replace })) }, classes: edits.map((e) => e.cls) };
}

const occurrences = (text, s) => { let n = 0; for (let i = text.indexOf(s); i !== -1; i = text.indexOf(s, i + 1)) n++; return n; };

/** Applies parsed edits in order (plain slices, no regex) to the files at the base SHA, then scans each result. */
export function applyProposal(proposal, readFileAtBase) {
  const files = new Map();
  for (const [i, e] of proposal.edits.entries()) {
    if (!files.has(e.path)) {
      const base = readFileAtBase(e.path);
      if (typeof base !== 'string') return fail('unknown_file', `unknown file ${e.path} (must exist as a file at the base SHA)`, { editIndex: i, path: e.path });
      files.set(e.path, { baseText: base, text: base });
    }
    const f = files.get(e.path), n = occurrences(f.text, e.search);
    if (n === 0) return fail('search_not_found', 'search must match exactly once (matched 0)', { editIndex: i, path: e.path });
    if (n > 1) return fail('search_ambiguous', `search must match exactly once (matched ${n})`, { editIndex: i, path: e.path });
    const at = f.text.indexOf(e.search);
    f.text = f.text.slice(0, at) + e.replace + f.text.slice(at + e.search.length);
  }
  const results = [];
  for (const [path, f] of files) {
    const s = scanResultingFile(path, f.baseText, f.text);
    if (!s.ok) return s;
    results.push({ path, cls: classifyPath(path), baseText: f.baseText, text: f.text, notices: s.notices });
  }
  return { ok: true, results };
}

/** parseProposal + applyProposal. readFileAtBase(path) returns the file text at the base SHA, or null/undefined. */
export function validateProposal(rawText, readFileAtBase) {
  const parsed = parseProposal(rawText);
  if (!parsed.ok) return parsed;
  const applied = applyProposal(parsed.proposal, readFileAtBase);
  return applied.ok ? { ok: true, proposal: parsed.proposal, results: applied.results } : applied;
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** Canonical string for the approval content hash (§6). Edits keep their order; results are sorted by path.
 * Fails closed: throws unless proposalId is a UUID v4, baseSha 40 hex, every sha256 64 lowercase hex, and the result
 * paths equal the set of edit paths. */
export function contentHashInput(row) {
  const bad = (why) => { throw new Error(`contentHashInput: ${why}`); };
  if (kind(row) !== 'object') bad('row must be an object');
  if (typeof row.proposalId !== 'string' || !UUID_V4.test(row.proposalId)) bad('proposalId must be a lower-case UUID v4');
  if (typeof row.baseSha !== 'string' || !/^[0-9a-f]{40}$/.test(row.baseSha)) bad('baseSha must be 40 lower-case hex');
  if (!Array.isArray(row.edits) || row.edits.length < 1 || !Array.isArray(row.results)) bad('edits and results must be arrays');
  for (const e of row.edits) if (kind(e) !== 'object' || ![e.path, e.search, e.replace].every((x) => typeof x === 'string')) bad('edit fields must be strings');
  for (const r of row.results) if (kind(r) !== 'object' || typeof r.path !== 'string' || typeof r.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(r.sha256)) bad('every result needs a path and a 64 lower-case hex sha256');
  const editPaths = [...new Set(row.edits.map((e) => e.path))].sort().join('\n'), resultPaths = row.results.map((r) => r.path).sort();
  if (resultPaths.join('\n') !== editPaths || new Set(resultPaths).size !== resultPaths.length) bad('result paths must equal the set of edit paths');
  return JSON.stringify({
    v: POLICY_VERSION, proposalId: row.proposalId, baseSha: row.baseSha,
    edits: row.edits.map((e) => ({ path: e.path, search: e.search, replace: e.replace })),
    results: [...row.results].map((r) => ({ path: r.path, sha256: r.sha256 })).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
  });
}
