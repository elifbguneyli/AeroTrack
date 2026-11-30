import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { useDb } from '../../hooks';
import { ACTIVITY_ACTION_LABELS } from '../../domain/labels';

/** Definition list of label/value pairs; undefined/empty values show an em dash. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="facts">
      {items.map(([k, v]) => (
        <div key={k} className="fact">
          <dt>{k}</dt>
          <dd>{v === undefined || v === null || v === '' ? '—' : v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <p>
      <Link to={to} className="back-link"><ArrowLeft size={14} aria-hidden="true" /> {children}</Link>
    </p>
  );
}

export function NotFound({ to, noun }: { to: string; noun: string }) {
  return (
    <>
      <PageHeader title={`${noun} not found`} />
      <EmptyState title={`This ${noun.toLowerCase()} does not exist`} message="It may have been deleted or the link is wrong." action={<Link className="btn" to={to}>Back to the list</Link>} />
    </>
  );
}

export function ActivityList({ entityId }: { entityId: string }) {
  const { activity } = useDb();
  const rows = activity.filter((a) => a.entityId === entityId).slice().reverse();
  return (
    <section className="card section" aria-labelledby={`act-${entityId}`}>
      <h2 id={`act-${entityId}`}>Activity</h2>
      {rows.length === 0 ? (
        <p className="muted">No activity recorded for this record.</p>
      ) : (
        <ol className="timeline">
          {rows.map((a) => (
            <li key={a.id}>
              <time dateTime={a.at} title={`${a.at} (UTC)`}>{a.at.slice(0, 10)}</time>
              <span><strong>{ACTIVITY_ACTION_LABELS[a.action]}</strong> — {a.summary}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
