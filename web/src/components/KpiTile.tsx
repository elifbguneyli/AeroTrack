import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Info } from 'lucide-react';

export interface KpiTileProps {
  label: string;
  value: ReactNode;
  unit?: string;
  /** Period / comparison line, e.g. "vs previous 30 days". */
  subline?: string;
  /** Definition shown on demand (tooltip). */
  definition?: string;
  /** Accent only for exceptions (overdue > 0 -> danger). */
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  /** Whole-tile drill-down link target. */
  to?: string;
  state?: 'ready' | 'loading' | 'empty' | 'error';
  errorMessage?: string;
}

export function KpiTile({ label, value, unit, subline, definition, tone = 'neutral', to, state = 'ready', errorMessage }: KpiTileProps) {
  const labelId = useId();
  const defId = useId();
  const [showDef, setShowDef] = useState(false);

  let body: ReactNode;
  if (state === 'loading') body = <span className="skeleton kpi-skeleton" role="status" aria-label="Loading" />;
  else if (state === 'error') body = <span className="kpi-sub" role="alert">{errorMessage ?? 'Could not load this value'}</span>;
  else if (state === 'empty') body = <span className="kpi-value">{'—'}<span className="sr-only"> No data yet</span></span>;
  else
    body = (
      <span className="kpi-value">
        {value}
        {unit && <span className="kpi-unit">{unit}</span>}
      </span>
    );

  return (
    <section className="kpi-tile" aria-labelledby={labelId} data-tone={tone}>
      <div className="kpi-label">
        {to ? <Link to={to} id={labelId}>{label}</Link> : <span id={labelId}>{label}</span>}
        {definition && (
          <button
            type="button"
            className="icon-btn"
            aria-label={`Definition of ${label}`}
            aria-expanded={showDef}
            aria-controls={defId}
            onClick={() => setShowDef((v) => !v)}
            onKeyDown={(e) => e.key === 'Escape' && setShowDef(false)}
          >
            <Info size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      {body}
      {subline && state === 'ready' && <span className="kpi-sub">{subline}</span>}
      {definition && showDef && <p id={defId} role="note" className="kpi-def">{definition}</p>}
    </section>
  );
}
