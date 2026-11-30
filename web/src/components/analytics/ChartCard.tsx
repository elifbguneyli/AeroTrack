import { useId, useState, type ReactNode } from 'react';
import { Table2 } from 'lucide-react';

export interface ChartTableColumn {
  header: string;
  numeric?: boolean;
}

interface ChartCardProps {
  title: string;
  /** Text summary shown in the figcaption (also read by screen readers). */
  summary: string;
  /** Accessible alternative to the chart. */
  tableCaption: string;
  columns: ChartTableColumn[];
  rows: ReactNode[][];
  /** The chart itself; rendered only when there is data and the browser can measure sizes. */
  children?: ReactNode;
  emptyMessage?: string;
  isEmpty?: boolean;
  /** Footer link / note (drill-down). */
  footer?: ReactNode;
}

/** True when ResizeObserver exists (Recharts needs it; absent in plain jsdom). */
export const canMeasure = typeof ResizeObserver !== 'undefined';

export function ChartCard({ title, summary, tableCaption, columns, rows, children, emptyMessage, isEmpty, footer }: ChartCardProps) {
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();
  const titleId = useId();
  return (
    <figure className="card chart-card" aria-labelledby={titleId}>
      <div className="chart-card-head">
        <h2 id={titleId}>{title}</h2>
        {!isEmpty && (
          <button type="button" className="btn btn-ghost" aria-expanded={showTable} aria-controls={tableId} onClick={() => setShowTable((v) => !v)}>
            <Table2 size={14} aria-hidden="true" /> {showTable ? 'Hide data table' : 'View data table'}
          </button>
        )}
      </div>
      {isEmpty ? (
        <p className="muted">{emptyMessage ?? 'No data yet.'}</p>
      ) : (
        <>
          <div className="chart-box" role="img" aria-label={`${title}. ${summary}`}>
            {canMeasure ? children : null}
          </div>
          <div id={tableId} className="chart-data" hidden={!showTable}>
            <table>
              <caption>{tableCaption}</caption>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c.header} scope="col" className={c.numeric ? 'num' : undefined}>{c.header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((cell, j) => (
                      <td key={j} className={columns[j]?.numeric ? 'num' : undefined}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <figcaption>{summary}</figcaption>
      {footer}
    </figure>
  );
}

export function ChartTooltip({ active, payload, label, unit, definition }: { active?: boolean; payload?: ReadonlyArray<{ value?: unknown; payload?: { label?: string } }>; label?: unknown; unit?: string; definition?: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  if (!p) return null;
  return (
    <div className="chart-tooltip">
      <strong>{String(p.payload?.label ?? label)}</strong>
      <span>{String(p.value)}{unit ? ` ${unit}` : ''}</span>
      {definition && <span className="def">{definition}</span>}
    </div>
  );
}
