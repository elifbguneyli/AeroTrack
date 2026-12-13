// GET /.netlify/functions/me -> { userId, role, aal, mfaEnrolled }. Role re-read from the database on every call.
// No email or other personal data is returned. ADR-0008 / ADR-0009.
import { json, problem, requireUser } from './_shared/auth.mjs';

/** Testable handler; `deps` injects env and the Supabase client factory in tests only. */
export async function handleMe(req, deps = {}) {
  if (req.method !== 'GET') return problem(405, 'method_not_allowed', 'Use GET.');
  const result = await requireUser(req, deps);
  if (!result.ok) return result.response;
  const { userId, role, aal, mfaEnrolled } = result.user;
  return json({ userId, role, aal, mfaEnrolled });
}

// Netlify passes (request, context); the context is deliberately not forwarded as deps.
export default async (req) => handleMe(req);
