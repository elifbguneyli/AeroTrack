/**
 * Redeploy confirmation (ADR-0012 §10; docs/architecture/version-json-contract.md §4).
 * Polls same-origin /version.json (no-store) at 5 s, x1.5 up to 30 s, 10-minute deadline; pauses while offline or
 * hidden. "Deployed" only when commit === mergeSha and context === 'production'. Never claims success otherwise.
 */
import { useEffect, useState } from 'react';

export type DeployState = 'idle' | 'waiting' | 'paused' | 'deployed' | 'newer' | 'timeout';
export interface DeployStatus { state: DeployState; liveCommit: string | null }

export interface DeployPollOptions { firstDelayMs?: number; maxDelayMs?: number; deadlineMs?: number }

const COMMIT = /^([0-9a-f]{40}|local)$/;
const CONTEXTS = ['production', 'deploy-preview', 'branch-deploy', 'dev'];

/** Strict for the known keys used here; unknown keys ignored. Invalid means "unknown" (null). */
export function parseVersion(raw: unknown): { commit: string; context: string } | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const v = raw as Record<string, unknown>;
  if (v.app !== 'aerotrack' || typeof v.commit !== 'string' || !COMMIT.test(v.commit)) return null;
  if (typeof v.context !== 'string' || !CONTEXTS.includes(v.context)) return null;
  return { commit: v.commit, context: v.context };
}

async function readVersion(): Promise<{ commit: string; context: string } | null> {
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    return res.ok ? parseVersion(await res.json()) : null;
  } catch {
    return null;
  }
}

export function useDeployStatus(mergeSha: string | null, opts: DeployPollOptions = {}): DeployStatus {
  const [result, setResult] = useState<DeployStatus & { sha: string | null }>({ sha: null, state: 'idle', liveCommit: null });
  const { firstDelayMs = 5000, maxDelayMs = 30_000, deadlineMs = 600_000 } = opts;

  useEffect(() => {
    if (!mergeSha) return undefined;
    let stopped = false;
    let paused = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = firstDelayMs;
    let baseline: string | null = null;
    const deadline = Date.now() + deadlineMs;
    const set = (state: DeployState, liveCommit: string | null) => {
      if (!stopped) setResult({ sha: mergeSha, state, liveCommit });
    };

    const tick = async () => {
      if (stopped) return;
      if (Date.now() > deadline) return set('timeout', null);
      if (!navigator.onLine || document.visibilityState === 'hidden') {
        paused = true;
        return set('paused', null);
      }
      const v = await readVersion();
      if (stopped) return;
      if (v) {
        if (v.commit === mergeSha && v.context === 'production') return set('deployed', v.commit);
        if (baseline === null) baseline = v.commit;
        else if (v.commit !== baseline && v.commit !== mergeSha) return set('newer', v.commit);
      }
      set('waiting', v?.commit ?? null);
      timer = setTimeout(() => void tick(), delay);
      delay = Math.min(delay * 1.5, maxDelayMs);
    };
    const resume = () => {
      if (paused && navigator.onLine && document.visibilityState !== 'hidden') {
        paused = false;
        void tick();
      }
    };
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [mergeSha, firstDelayMs, maxDelayMs, deadlineMs]);

  if (!mergeSha) return { state: 'idle', liveCommit: null };
  if (result.sha !== mergeSha) return { state: 'waiting', liveCommit: null };
  return { state: result.state, liveCommit: result.liveCommit };
}

export function deployMessage(s: DeployStatus, mergeSha: string): string {
  const sha7 = (x: string | null) => (x ?? '').slice(0, 7);
  switch (s.state) {
    case 'deployed': return `Deployed ${sha7(mergeSha)}`;
    case 'newer': return `A newer deploy (${sha7(s.liveCommit)}) is live; this merge may be included, but it was not confirmed.`;
    case 'timeout': return 'Not confirmed within 10 minutes; check Netlify deploys.';
    case 'paused': return 'Waiting for the deploy (paused while offline or while this tab is hidden).';
    default: return `Waiting for Netlify to deploy ${sha7(mergeSha)}…`;
  }
}
