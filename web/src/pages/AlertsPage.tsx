import { useSearchParams, Link } from 'react-router-dom';
import { BellOff } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAlerts } from '../hooks';
import { ALERT_SEVERITY_LABELS, ALERT_TYPE_LABELS, ENTITY_TYPE_LABELS } from '../domain/labels';
import { ALERT_SEVERITIES, ALERT_TYPES, ENTITY_TYPES, type Alert } from '../domain/types';
import { SEVERITY_TONE, entityPath, options } from './shared/format';

function when(a: Alert): string {
  if (a.daysOverdue !== undefined) return `${a.daysOverdue} day(s) overdue (due ${a.dueDate})`;
  if (a.daysUntil !== undefined) return `due in ${a.daysUntil} day(s) (${a.dueDate})`;
  return `due ${a.dueDate}`;
}

export default function AlertsPage() {
  const alerts = useAlerts();
  const [params, setParams] = useSearchParams();
  const sel = { severity: params.get('severity') ?? '', type: params.get('type') ?? '', entity: params.get('entity') ?? '' };
  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };
  const visible = alerts.filter(
    (a) => (!sel.severity || a.severity === sel.severity) && (!sel.type || a.type === sel.type) && (!sel.entity || a.entity === sel.entity),
  );
  const select = (id: keyof typeof sel, label: string, all: string, opts: { value: string; label: string }[]) => (
    <label className="table-filter">
      {label}
      <select className="select" value={sel[id]} onChange={(e) => setParam(id, e.target.value)}>
        <option value="">{all}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
  return (
    <>
      <PageHeader title="Alerts" description="Derived from current orders, repairs and shipments. They clear when the record changes." />
      <div className="filter-bar">
        {select('severity', 'Severity', 'All severities', options(ALERT_SEVERITIES, ALERT_SEVERITY_LABELS))}
        {select('type', 'Alert type', 'All types', options(ALERT_TYPES, ALERT_TYPE_LABELS))}
        {select('entity', 'Record type', 'All records', options(ENTITY_TYPES, ENTITY_TYPE_LABELS))}
        {(sel.severity || sel.type || sel.entity) && <button type="button" className="btn-link" onClick={() => setParams({}, { replace: true })}>Clear filters</button>}
      </div>
      {alerts.length === 0 ? (
        <EmptyState icon={<BellOff size={32} aria-hidden="true" />} title="No open alerts" message="Nothing is overdue or due soon right now." />
      ) : visible.length === 0 ? (
        <EmptyState title="No alerts match your filters" action={<button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>Clear filters</button>} />
      ) : (
        ALERT_SEVERITIES.map((sev) => {
          const group = visible.filter((a) => a.severity === sev);
          if (group.length === 0) return null;
          return (
            <section key={sev} className="alert-group" aria-labelledby={`alerts-${sev}`}>
              <h2 id={`alerts-${sev}`}>{ALERT_SEVERITY_LABELS[sev]} ({group.length})</h2>
              <ul className="alert-list">
                {group.map((a) => (
                  <li key={a.id} className="card alert-item">
                    <div>
                      <StatusBadge tone={SEVERITY_TONE[a.severity]} label={ALERT_SEVERITY_LABELS[a.severity]} />{' '}
                      <strong>{a.title}</strong>
                      <div className="alert-meta">{ALERT_TYPE_LABELS[a.type]} · {ENTITY_TYPE_LABELS[a.entity]} · {when(a)}</div>
                    </div>
                    <Link to={entityPath(a.entity, a.entityId)} aria-label={`Open ${a.entityLabel}`}>Open {a.entityLabel}</Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </>
  );
}
