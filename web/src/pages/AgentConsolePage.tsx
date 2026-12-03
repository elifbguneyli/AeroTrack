import { useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bot, ClipboardCopy, Cpu, FolderOpen, Sparkles, Users, UserPlus } from 'lucide-react';
import { AGENTS, KNOWLEDGE, SKILLS, findAgent } from '../agents/registry';
import { suggestedQuestionsFor } from '../agents/suggestedQuestions';
import { ExternalLink } from '../components/ExternalLink';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge, type StatusTone } from '../components/StatusBadge';
import { useToast } from '../components/useToast';
import type { AgentProfile } from '../lib/agentParser';
import {
  CORE_SKILLS,
  buildClaudeCommand,
  buildContextBundle,
  buildCreateAgentRequest,
  knowledgePath,
  repoFileUrl,
  validateNewAgent,
  type ModelChoice,
  type NewAgentSpec,
} from '../lib/agentPrompts';
import { detectWebGpu, type WebGpuStatus } from '../lib/webgpu';
import '../styles/agents.css';

const MODEL_TONE: Record<string, StatusTone> = { opus: 'info', sonnet: 'success', haiku: 'neutral' };

const MODEL_NOTE: Record<string, string> = {
  opus: 'Opus — high-stakes judgement',
  sonnet: 'Sonnet — high-volume specialist work',
  haiku: 'Haiku — fast housekeeping',
};

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the manual-copy message */
  }
  return false;
}

function useCopy() {
  const toast = useToast();
  return async (text: string, what: string) => {
    const ok = await copyText(text);
    toast.notify(
      ok
        ? { tone: 'success', title: `${what} copied`, message: 'Paste it into a terminal in your local AeroTrack clone.' }
        : { tone: 'error', title: 'Copy not available', message: 'Select the text in the preview and copy it manually.' },
    );
  };
}

function useWebGpuStatus(): WebGpuStatus | null {
  const [status, setStatus] = useState<WebGpuStatus | null>(null);
  useEffect(() => {
    let alive = true;
    void detectWebGpu().then((s) => {
      if (alive) setStatus(s);
    });
    return () => {
      alive = false;
    };
  }, []);
  return status;
}

export default function AgentConsolePage() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('');
  const selected = findAgent(params.get('agent')) ?? AGENTS[0];
  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return AGENTS;
    return AGENTS.filter((a) => `${a.firstName} ${a.role} ${a.id} ${a.description}`.toLowerCase().includes(q));
  }, [filter]);

  const select = (id: string) => setParams({ agent: id }, { replace: true });

  if (!selected) {
    return (
      <>
        <PageHeader title="AI Experts" />
        <p className="muted">No agent definitions were found in .claude/agents/.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="AI Experts"
        description={`Agent Console for the ${AGENTS.length} AeroTrack expert agents defined in .claude/agents/. Prepare questions for an expert and run them with Claude Code; local in-browser AI is planned.`}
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
                <button
                  type="button"
                  className={`agent-item${a.id === selected.id ? ' is-active' : ''}`}
                  aria-current={a.id === selected.id ? 'true' : undefined}
                  onClick={() => select(a.id)}
                >
                  <span className="agent-avatar" aria-hidden="true">{a.firstName.slice(0, 1)}</span>
                  <span className="agent-item-text">
                    <span className="agent-item-name">{a.firstName}</span>
                    <span className="agent-item-role">{a.role}</span>
                  </span>
                  <span className={`model-pill model-${a.model}`}>{a.model}</span>
                </button>
              </li>
            ))}
            {visible.length === 0 && <li className="muted">No agents match “{filter}”.</li>}
          </ul>
        </aside>

        <div className="agent-main">
          <AgentProfileCard agent={selected} />
          {selected.id === 'meta-agent' ? (
            <CreateAgentPanel key={selected.id} meta={selected} />
          ) : (
            <AskPanel key={selected.id} agent={selected} teamMode={selected.id === 'orchestrator'} />
          )}
        </div>
      </div>
    </>
  );
}

function AgentProfileCard({ agent }: { agent: AgentProfile }) {
  const knowledge = KNOWLEDGE[agent.id] ?? [];
  return (
    <section className="card agent-profile" aria-labelledby="agent-profile-title">
      <div className="agent-profile-head">
        <span className="agent-avatar agent-avatar-lg" aria-hidden="true">{agent.firstName.slice(0, 1)}</span>
        <div>
          <h2 id="agent-profile-title">
            {agent.firstName} <span className="muted">· {agent.role}</span>
          </h2>
          <div className="inline-badges">
            <StatusBadge tone={MODEL_TONE[agent.model] ?? 'neutral'} label={MODEL_NOTE[agent.model] ?? `Model: ${agent.model}`} />
            <code className="agent-id">{agent.id}</code>
          </div>
        </div>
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
      <details className="agent-details">
        <summary>Knowledge folder and research</summary>
        <p>
          <FolderOpen size={14} aria-hidden="true" />{' '}
          <ExternalLink href={repoFileUrl(knowledgePath(agent.id))}>{knowledgePath(agent.id)}</ExternalLink>{' '}
          <span className="muted">({knowledge.length} indexed document{knowledge.length === 1 ? '' : 's'})</span>
        </p>
        {knowledge.length > 0 && (
          <ul>{knowledge.map((k) => <li key={k.file}><code>{k.file}</code> <span className="muted">— {k.purpose}</span></li>)}</ul>
        )}
        <p className="field-hint">Research read before every task:</p>
        <ul>
          {agent.research.map((r) => (
            <li key={r}>{r.includes('(') ? <code>{r}</code> : <ExternalLink href={repoFileUrl(r)} hideIcon><code>{r}</code></ExternalLink>}</li>
          ))}
        </ul>
        <p className="field-hint">
          Agent definition: <ExternalLink href={repoFileUrl(agent.sourcePath)} hideIcon><code>{agent.sourcePath}</code></ExternalLink>
        </p>
      </details>
    </section>
  );
}

function LocalAiStatus() {
  const gpu = useWebGpuStatus();
  return (
    <div className="local-ai-status" role="status">
      <Cpu size={16} aria-hidden="true" />
      <div>
        <strong>Local AI engine: not installed in this version.</strong>{' '}
        No AI model runs here and nothing you type is sent anywhere. Copy the command below and run it with Claude Code.
        <div className="muted">
          {gpu === null ? 'Checking WebGPU support…' : gpu.detail}{' '}
          <ExternalLink href={repoFileUrl('docs/local-ai-architecture.md')}>Planned local AI architecture</ExternalLink>
        </div>
      </div>
    </div>
  );
}

function AskPanel({ agent, teamMode }: { agent: AgentProfile; teamMode: boolean }) {
  const [question, setQuestion] = useState('');
  const copy = useCopy();
  const inputId = useId();
  const suggestions = suggestedQuestionsFor(agent.id, agent.role);
  const ready = question.trim().length > 0;
  const command = ready ? buildClaudeCommand(agent.id, question) : '';

  return (
    <section className="card chat-panel" aria-labelledby="chat-title">
      <h2 id="chat-title" className="chat-title">
        {teamMode ? <><Users size={18} aria-hidden="true" /> Ask the Whole Team <span className="muted">(via {agent.firstName}, the orchestrator)</span></>
          : <><Bot size={18} aria-hidden="true" /> Ask {agent.firstName}</>}
      </h2>
      {teamMode && (
        <p className="muted">
          {agent.firstName} breaks your question into tasks, delegates them to the specialist agents, runs independent work in parallel and
          consolidates the answer.
        </p>
      )}
      <LocalAiStatus />
      <div className="suggested">
        <p className="field-label"><Sparkles size={14} aria-hidden="true" /> Suggested questions</p>
        <ul className="plain-list suggested-list">
          {suggestions.map((s) => (
            <li key={s}>
              <button type="button" className="btn btn-ghost suggested-btn" onClick={() => setQuestion(s)}>{s}</button>
            </li>
          ))}
        </ul>
      </div>
      <form className="chat-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (ready) void copy(command, 'Claude Code command'); }}>
        <label className="field" htmlFor={inputId}>
          <span className="field-label">Your question for {teamMode ? 'the team' : agent.firstName}</span>
          <textarea
            id={inputId}
            className="input chat-input"
            rows={4}
            maxLength={2000}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Type a business question or pick a suggestion above"
          />
        </label>
        <div className="action-row">
          <button type="submit" className="btn btn-primary" disabled={!ready}>
            <ClipboardCopy size={16} aria-hidden="true" /> Copy Claude Code command
          </button>
          <button type="button" className="btn" disabled={!ready} onClick={() => void copy(buildContextBundle(agent, question), 'Prompt with context')}>
            Copy prompt with context
          </button>
          <button type="button" className="btn btn-ghost" disabled={!ready} onClick={() => setQuestion('')}>Clear</button>
        </div>
      </form>
      {ready && (
        <div className="command-preview">
          <p className="field-hint">Run in your local clone of the repository (requires Claude Code):</p>
          <pre><code>{command}</code></pre>
        </div>
      )}
    </section>
  );
}

const EMPTY_SPEC: NewAgentSpec = { id: '', firstName: '', role: '', purpose: '', model: 'sonnet', skills: [] };

function CreateAgentPanel({ meta }: { meta: AgentProfile }) {
  const [spec, setSpec] = useState<NewAgentSpec>(EMPTY_SPEC);
  const [submitted, setSubmitted] = useState(false);
  const copy = useCopy();
  const errors = validateNewAgent(spec, AGENTS.map((a) => a.id));
  const valid = Object.keys(errors).length === 0;
  const optionalSkills = Object.keys(SKILLS).filter((s) => !(CORE_SKILLS as readonly string[]).includes(s)).sort();
  const command = valid ? buildClaudeCommand(meta.id, buildCreateAgentRequest(spec)) : '';
  const set = <K extends keyof NewAgentSpec>(key: K, value: NewAgentSpec[K]) => setSpec((s) => ({ ...s, [key]: value }));
  const showError = (key: keyof NewAgentSpec) => (submitted || spec[key] !== EMPTY_SPEC[key] ? errors[key] : undefined);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (valid) void copy(command, 'Create-agent command');
  };

  return (
    <section className="card chat-panel" aria-labelledby="create-title">
      <h2 id="create-title" className="chat-title"><UserPlus size={18} aria-hidden="true" /> Create New Agent <span className="muted">(via {meta.firstName}, the meta agent)</span></h2>
      <p className="muted">
        Describe the expert you need. {meta.firstName} creates the agent file, its knowledge folder and the documentation, then validates the team.
        Existing agents are reused, never duplicated.
      </p>
      <LocalAiStatus />
      <form className="form-grid" onSubmit={onSubmit} noValidate>
        <Field label="Agent id" hint="Lowercase, hyphenated, e.g. technical-writer" error={showError('id')}>
          {(id, describedBy) => <input id={id} aria-describedby={describedBy} className="input" value={spec.id} onChange={(e) => set('id', e.target.value)} />}
        </Field>
        <Field label="Persona first name" error={showError('firstName')}>
          {(id, describedBy) => <input id={id} aria-describedby={describedBy} className="input" value={spec.firstName} onChange={(e) => set('firstName', e.target.value)} />}
        </Field>
        <Field label="Role" error={showError('role')}>
          {(id, describedBy) => <input id={id} aria-describedby={describedBy} className="input" value={spec.role} onChange={(e) => set('role', e.target.value)} />}
        </Field>
        <Field label="Model">
          {(id) => (
            <select id={id} className="input" value={spec.model} onChange={(e) => set('model', e.target.value as ModelChoice)}>
              <option value="opus">Opus — high-stakes judgement</option>
              <option value="sonnet">Sonnet — specialist work</option>
              <option value="haiku">Haiku — fast housekeeping</option>
            </select>
          )}
        </Field>
        <Field label="Purpose and responsibilities" error={showError('purpose')} wide>
          {(id, describedBy) => (
            <textarea id={id} aria-describedby={describedBy} className="input" rows={3} maxLength={1500} value={spec.purpose} onChange={(e) => set('purpose', e.target.value)} />
          )}
        </Field>
        <fieldset className="skill-picker">
          <legend className="field-label">Skills to preload</legend>
          <p className="field-hint">Always included: {CORE_SKILLS.join(', ')}.</p>
          <div className="skill-options">
            {optionalSkills.map((s) => (
              <label key={s} className="check" title={SKILLS[s]?.description}>
                <input
                  type="checkbox"
                  checked={spec.skills.includes(s)}
                  onChange={(e) => set('skills', e.target.checked ? [...spec.skills, s] : spec.skills.filter((x) => x !== s))}
                />
                {s}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="action-row">
          <button type="submit" className="btn btn-primary"><ClipboardCopy size={16} aria-hidden="true" /> Copy create-agent command</button>
          <button type="button" className="btn btn-ghost" onClick={() => { setSpec(EMPTY_SPEC); setSubmitted(false); }}>Reset form</button>
        </div>
      </form>
      {valid && (
        <div className="command-preview">
          <p className="field-hint">Run in your local clone of the repository (requires Claude Code):</p>
          <pre><code>{command}</code></pre>
        </div>
      )}
    </section>
  );
}

function Field({ label, hint, error, wide, children }: {
  label: string;
  hint?: string;
  error?: string;
  wide?: boolean;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = [hint ? hintId : '', error ? errId : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${wide ? ' field-wide' : ''}`}>
      <label className="field-label" htmlFor={id}>{label}</label>
      {children(id, describedBy)}
      {hint && <span id={hintId} className="field-hint">{hint}</span>}
      {error && <span id={errId} className="field-error">{error}</span>}
    </div>
  );
}
