// GET /.netlify/functions/agent-base?path=<Class A / A+ path> -> { baseSha, path, text }
// The file is read at the SHA of main's head (one consistent base). Class B/C and non-canonical paths are refused.
import { json, problem } from './_shared/auth.mjs';
import { failureResponse, guard } from './_shared/pipeline.mjs';
import { canonicalisePath, classifyPath } from '../../shared/agentPolicy.mjs';

export async function handleAgentBase(req, deps = {}) {
  const g = await guard(req, deps, { method: 'GET' });
  if (!g.ok) return g.response;
  const raw = new URL(req.url).searchParams.get('path');
  const c = canonicalisePath(raw, 'app');
  if (!c.ok) return problem(400, c.code, c.reason);
  const cls = classifyPath(c.path);
  if (cls !== 'A' && cls !== 'A+') return problem(403, 'path_denied', 'This path cannot be changed from the app.', { path: c.path });
  try {
    const baseSha = await g.github.getMainHead();
    const file = await g.github.getFile(c.path, baseSha);
    if (!file) return problem(404, 'not_found', 'File not found at main.');
    return json({ baseSha, path: c.path, text: file.text });
  } catch (e) {
    return failureResponse(e);
  }
}

export default async (req) => handleAgentBase(req);
