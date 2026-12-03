import { MODELS, type ModelId } from '../../ai/models';
import type { StoredChatMessage } from '../../ai/localStore';

/** Renders a conversation. Model output is shown as plain text (React-escaped), never as HTML. */
export function ChatThread({ messages, pending, emptyText }: { messages: StoredChatMessage[]; pending?: string; emptyText: string }) {
  if (messages.length === 0 && pending === undefined) return <p className="muted chat-empty">{emptyText}</p>;
  return (
    <ol className="chat-thread plain-list" aria-label="Conversation">
      {messages.map((m, i) => (
        <li key={`${m.at}-${i}`} className={`chat-msg chat-${m.role}`}>
          <div className="chat-meta">
            {m.role === 'user' ? 'You' : m.speaker ?? 'Agent'}
            {m.role === 'assistant' && m.modelId && <span className="muted"> · generated locally by {MODELS[m.modelId as ModelId]?.label ?? m.modelId}</span>}
          </div>
          <div className="chat-text">{m.content}</div>
          {m.sources && m.sources.length > 0 && (
            <details className="chat-sources">
              <summary>Sources used ({m.sources.length})</summary>
              <ul>{m.sources.map((s) => <li key={s}>{s}</li>)}</ul>
            </details>
          )}
        </li>
      ))}
      {pending !== undefined && (
        <li className="chat-msg chat-assistant" aria-live="polite">
          <div className="chat-meta">Generating on this device…</div>
          <div className="chat-text">{pending || '…'}</div>
        </li>
      )}
    </ol>
  );
}
