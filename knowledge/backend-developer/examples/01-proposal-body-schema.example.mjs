// Worked example 1 (Diego): strict request-body validation for POST /.netlify/functions/approve-proposal.
import assert from 'node:assert/strict';
function parseApproveBody(json) {
  let b; try { b = JSON.parse(json); } catch { return { error: 'invalid_json' }; }
  const keys = Object.keys(b ?? {});
  if (keys.some((k) => !['proposalId', 'decision', 'comment'].includes(k))) return { error: 'unknown_field' };
  if (typeof b.proposalId !== 'string' || !/^p-\d{4,}$/.test(b.proposalId)) return { error: 'bad_proposal_id' };
  if (!['approve', 'reject'].includes(b.decision)) return { error: 'bad_decision' };
  if (b.comment !== undefined && (typeof b.comment !== 'string' || b.comment.length > 500)) return { error: 'bad_comment' };
  return { value: { proposalId: b.proposalId, decision: b.decision, comment: b.comment ?? '' } };
}
assert.deepEqual(parseApproveBody('{"proposalId":"p-0007","decision":"approve"}').value, { proposalId: 'p-0007', decision: 'approve', comment: '' });
assert.equal(parseApproveBody('{"proposalId":"p-0007","decision":"approve","role":"super_admin"}').error, 'unknown_field');
assert.equal(parseApproveBody('{"proposalId":"../x","decision":"approve"}').error, 'bad_proposal_id');
assert.equal(parseApproveBody('nope').error, 'invalid_json');
console.log('PASS strict body schema: unknown fields (e.g. a smuggled role) rejected');
