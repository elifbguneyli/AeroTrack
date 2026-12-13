// Worked example 2 (Arjun): deterministic line diff (LCS) for the review screen. Text-only rendering, no HTML from the model.
import assert from 'node:assert/strict';

function lineDiff(a, b) {
  const A = a.split('\n'), B = b.split('\n');
  const L = Array.from({ length: A.length + 1 }, () => Array(B.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--)
    L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { out.push(`  ${A[i]}`); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push(`- ${A[i++]}`);
    else out.push(`+ ${B[j++]}`);
  }
  while (i < A.length) out.push(`- ${A[i++]}`);
  while (j < B.length) out.push(`+ ${B[j++]}`);
  return out;
}

const d = lineDiff('# How It Works\nStep 1\nStep 2', '# How It Works\nStep 1\nStep 1b\nStep 2');
assert.deepEqual(d, ['  # How It Works', '  Step 1', '+ Step 1b', '  Step 2']);
assert.deepEqual(lineDiff('a', 'b'), ['- a', '+ b']);
console.log('PASS diff:\n' + d.join('\n'));
