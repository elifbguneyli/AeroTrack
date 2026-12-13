import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FolderOpen, Trash2, Users, UserPlus } from 'lucide-react';
import { AGENTS, KNOWLEDGE, SKILLS } from '../agents/registry';
import { ProposeChangePanel } from '../agentChanges/ProposeChangePanel';
import { LocalAiProvider } from '../ai/LocalAiProvider';
import { loadChats, loadCustomAgents, saveChats, saveCustomAgents, type StoredChatMessage } from '../ai/localStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ExternalLink } from '../components/ExternalLink';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge, type StatusTone } from '../components/StatusBadge';
import type { AgentProfile } from '../lib/agentParser';
import { knowledgePath, repoFileUrl } from '../lib/agentPrompts';
import { AgentChat } from './agentConsole/AgentChat';
import { AgentGenerator } from './agentConsole/AgentGenerator';
import { LocalAiPanel } from './agentConsole/LocalAiPanel';
import { TeamChat } from './agentConsole/TeamChat';
import '../styles/agents.css';

const MODEL_TONE: Record<string, StatusTone> = { opus: 'info', sonnet: 'success', haiku: 'neutral', local: 'warning' };
const MODEL_NOTE: Record<string, string> = {
  opus: 'Claude Code model: Opus (high-stakes judgement)',
  sonnet: 'Claude Code model: Sonnet (specialist work)',
  haiku: 'Claude Code model: Haiku (fast housekeeping)',
  local: 'Generated agent (stored in this browser)',
};

export default function AgentConsolePage() {
  return (
    <LocalAiProvider>
      <AgentConsole />
    </LocalAiProvider>
  );
}

function AgentConsole() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('');
  const [custom, setCustom] = useState<AgentProfile[]>(() => loadCustomAgents());
  const [chats, setChats] = useState<Record<string, StoredChatMessage[]>>(() => loadChats());
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<AgentProfile | null>(null);
  const all = useMemo(() => [...AGENTS, ...custom], [custom]);
  const selected = all.find((a) => a.id === params.get('agent')) ?? AGENTS[0];
  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? all.filter((a) => `${a.firstName} ${a.role} ${a.id} ${a.description}`.toLowerCase().includes(q)) : all;
  }, [all, filter]);

  const select = (id: string) => {
    if (!busy) setParams({ agent: id }, { replace: true });
  };

  const setHistory = useCallback((agentId: string, messages: StoredChatMessage[]) => {
    setChats((prev) => {
      const next = { ...prev, [agentId]: messages };
      saveChats(next);
      return next;
    });
  }, []);

  const approveAgent = (agent: AgentProfile) => {
    const next = [...custom.filter((a) => a.id !== agent.id), agent];
    setCustom(next);
    saveCustomAgents(next);
    setParams({ agent: agent.id }, { replace: true });
  };

  const deleteAgent = (agent: AgentProfile) => {
    const next = custom.filter((a) => a.id !== agent.id);
    setCustom(next);
    saveCustomAgents(next);
    setHistory(agent.id, []);
    setToDelete(null);
    setParams({ agent: 'meta-agent' }, { replace: true });
  };

  if (!selected) {
    return (
      <>
        <PageHeader title="AI Experts" />
        <p className="muted">No agent definitions were found in .claude/agents/.</p>
      </>
    );
  }

  const history = chats[selected.id] ?? [];
  return (
    <>
      <PageHeader
        title="AI Experts"
        description={`Chat with the ${AGENTS.length} AeroTrack expert agents from .claude/agents/ using a small language model that runs locally in your browser. No API keys, no cloud AI service.`}
      />
      <div className="agent-console">
        <aside className="agent-list card" aria-label="Expert agents">
          <div className="agent-quick">
            <button type="button" className={`btn ${selected.id === 'orchestrator' ? 'btn-primary' : ''}`} onClick={() => select('orchestrator')}>
              <Users size={16} aria-hidden="true" /> Ask the Whole Team
            </button>
            <button type="button" className={`btn ${selected.id === 'meta-agent' ? 'btn-primary' : ''}`} onClick={() => select('meta-agent')}>
              <UserPlus size={16} aria-hidden="true" /> Create New Agent
            </button>
          </div>
          <label className="field">
            <span className="field-label">Search agents</span>
            <input className="input" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Name, role or expertise" />
          </label>
          <ul className="agent-items plain-list">
            {visible.map((a) => (
              <li key={a.id}>
                <button type="button" className={`agent-item${a.id === selected.id ? ' is-active' : ''}`} aria-current={a.id === selected.id ? 'true' : undefined} onClick={() => select(a.id)} disabled={busy && a.id !== selected.id}>
                  <span className="agent-avatar" aria-hidden="true">{a.firstName.slice(0, 1)}</span>
                  <span className="agent-item-text">
                    <span className="agent-item-name">{a.firstName}</span>
                    <span className="agent-item-role">{a.role}</span>
                  </span>
                  <span className={`model-pill model-${a.model}`}>{a.model === 'local' ? 'new' : a.model}</span>
                </button>
              </li>
            ))}
            {visible.length === 0 && <li className="muted">No agents match “{filter}”.</li>}
          </ul>
        </aside>

        <div className="agent-main">
          <LocalAiPanel />
          <AgentProfileCard agent={selected} onDelete={selected.id.startsWith('custom-') ? () => setToDelete(selected) : undefined} />
          {selected.id === 'meta-agent' ? (
            <AgentGenerator meta={selected} existingIds={all.map((a) => a.id)} onApprove={approveAgent} busy={busy} setBusy={setBusy} />
          ) : selected.id === 'orchestrator' ? (
            <TeamChat key={selected.id} orchestrator={selected} agents={all} history={history} onHistory={(m) => setHistory(selected.id, m)} busy={busy} setBusy={setBusy} />
          ) : (
            <AgentChat key={selected.id} agent={selected} history={history} onHistory={(m) => setHistory(selected.id, m)} busy={busy} setBusy={setBusy} />
          )}
          <ProposeChangePanel busy={busy} setBusy={setBusy} />
        </div>
      </div>
      <ConfirmDialog
        open={toDelete !== null}
        title={`Delete ${toDelete?.firstName ?? 'agent'}?`}
        message="The generated agent and its conversation are removed from this browser."
        confirmLabel="Delete agent"
        tone="danger"
        onConfirm={() => toDelete && deleteAgent(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}

function AgentProfileCard({ agent, onDelete }: { agent: AgentProfile; onDelete?: () => void }) {
  const knowledge = KNOWLEDGE[agent.id] ?? [];
  const isRepo = !agent.id.startsWith('custom-');
  return (
    <section className="card agent-profile" aria-labelledby="agent-profile-title">
      <div className="agent-profile-head">
        <span className="agent-avatar agent-avatar-lg" aria-hidden="true">{agent.firstName.slice(0, 1)}</span>
        <div>
          <h2 id="agent-profile-title">{agent.firstName} <span className="muted">· {agent.role}</span></h2>
          <div className="inline-badges">
            <StatusBadge tone={MODEL_TONE[agent.model] ?? 'neutral'} label={MODEL_NOTE[agent.model] ?? `Model: ${agent.model}`} />
            <code className="agent-id">{agent.id}</code>
          </div>
        </div>
        {onDelete && <button type="button" className="btn btn-ghost agent-delete" onClick={onDelete}><Trash2 size={16} aria-hidden="true" /> Delete agent</button>}
      </div>
      <p>{agent.description}</p>
      <dl className="facts agent-facts">
        <div className="fact"><dt>Personality</dt><dd>{agent.personality}</dd></div>
        <div className="fact"><dt>Communication style</dt><dd>{agent.communicationStyle}</dd></div>
        <div className="fact"><dt>Working approach</dt><dd>{agent.workingApproach}</dd></div>
      </dl>
      <details className="agent-details">
        <summary>Expertise and responsibilities ({agent.responsibilities.length})</summary>
        <ul>{agent.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
        {agent.collaboration && <p><strong>Collaboration:</strong> {agent.collaboration}</p>}
      </details>
      <details className="agent-details">
        <summary>Skills ({agent.skills.length})</summary>
        <ul className="skill-list plain-list">
          {agent.skills.map((s) => (
            <li key={s}>
              <ExternalLink href={repoFileUrl(`.claude/skills/${s}/SKILL.md`)} hideIcon><code>{s}</code></ExternalLink>
              <span className="muted"> — {SKILLS[s]?.description ?? 'Skill file not found.'}</span>
            </li>
          ))}
        </ul>
      </details>
      {isRepo && (
        <details className="agent-details">
          <summary>Knowledge folder and research</summary>
          <p>
            <FolderOpen size={14} aria-hidden="true" /> <ExternalLink href={repoFileUrl(knowledgePath(agent.id))}>{knowledgePath(agent.id)}</ExternalLink>{' '}
            <span className="muted">({knowledge.length} indexed document{knowledge.length === 1 ? '' : 's'})</span>
          </p>
          {knowledge.length > 0 && <ul>{knowledge.map((k) => <li key={k.file}><code>{k.file}</code> <span className="muted">— {k.purpose}</span></li>)}</ul>}
          <p className="field-hint">Research read before every task (also used to ground local answers):</p>
          <ul>
            {agent.research.map((r) => (
              <li key={r}>{r.includes('(') ? <code>{r}</code> : <ExternalLink href={repoFileUrl(r)} hideIcon><code>{r}</code></ExternalLink>}</li>
            ))}
          </ul>
          <p className="field-hint">Agent definition: <ExternalLink href={repoFileUrl(agent.sourcePath)} hideIcon><code>{agent.sourcePath}</code></ExternalLink></p>
        </details>
      )}
    </section>
  );
}
