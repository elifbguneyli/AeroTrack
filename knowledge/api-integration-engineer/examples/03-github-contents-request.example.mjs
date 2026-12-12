// Worked example 3 (Ines): build (not send) the GitHub "create or update file contents" request for an approved proposal.
// Source: https://docs.github.com/rest/repos/contents (PUT /repos/{owner}/{repo}/contents/{path}; needs Contents: write;
// workflow files additionally need Workflows: write). Retrieved 2026-12-12. No network call, no token.
import assert from 'node:assert/strict';

function buildPutContents({ owner, repo, path, branch, newText, baseSha, proposalId, approverId }) {
  if (path.startsWith('.github/')) throw new Error('Denied path');
  if (!/^[0-9a-f]{40}$/.test(baseSha)) throw new Error('Base blob SHA required');
  return {
    method: 'PUT',
    url: `https://api.github.com/repos/${owner}/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`,
    headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10' /* Authorization added server-side only */ },
    body: {
      message: `agent(${proposalId}): apply approved proposal\n\nApproved-by: ${approverId}`,
      content: Buffer.from(newText, 'utf8').toString('base64'),
      sha: baseSha,
      branch,
    },
  };
}

const req = buildPutContents({ owner: 'elifbguneyli', repo: 'AeroTrack', path: 'docs/how it works.md', branch: 'agent/p-0007',
  newText: '# How It Works\n', baseSha: 'a'.repeat(40), proposalId: 'p-0007', approverId: 'user-uuid-synthetic' });
assert.equal(req.url.endsWith('/contents/docs/how%20it%20works.md'), true);
assert.equal(Buffer.from(req.body.content, 'base64').toString(), '# How It Works\n');
assert.equal('Authorization' in req.headers, false);
assert.throws(() => buildPutContents({ ...req, path: '.github/workflows/ci.yml', baseSha: 'a'.repeat(40) }), /Denied/);
console.log('PASS', req.method, req.url);
