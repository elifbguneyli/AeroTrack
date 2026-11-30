import { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCollection } from '../../hooks';
import {
  GRADE_BANDS,
  SCORE_WEIGHTS,
  SUPPLIER_SCORE_DEFINITION,
  OTD_DEFINITION,
  allSupplierPerformance,
  type Grade,
  type SupplierPerformance,
} from '../../lib/kpi';
import { DataTable, type Column } from '../DataTable';
import { StatusBadge, type StatusTone } from '../StatusBadge';
import { ChartCard, ChartTooltip } from './ChartCard';
import { shortName } from './format';
import './analytics.css';

const GRADE_TONES: Record<Grade, StatusTone> = { A: 'success', B: 'info', C: 'warning', D: 'danger' };

const dash = '—';

function GradeCell({ p }: { p: SupplierPerformance }) {
  if (p.insufficientData) {
    return (
      <span className="score-cell">
        <StatusBadge tone="neutral" label="Insufficient data" />
        <span className="sr-only">{p.insufficientReason}</span>
      </span>
    );
  }
  return (
    <span className="score-cell">
      <StatusBadge tone={GRADE_TONES[p.grade as Grade]} label={`Grade ${p.grade}`} />
      <span className="panel-note">based on {p.completedOrders} orders</span>
    </span>
  );
}

const columns: Column<SupplierPerformance>[] = [
  { key: 'name', header: 'Supplier', sortValue: (p) => p.name.toLowerCase(), cell: (p) => p.name },
  {
    key: 'otd',
    header: 'On-time %',
    numeric: true,
    sortValue: (p) => p.otd.percent ?? -1,
    cell: (p) => (p.otd.percent === null ? dash : `${p.otd.percent}% (${p.otd.onTime}/${p.otd.delivered})`),
  },
  { key: 'orders', header: 'Completed orders', numeric: true, sortValue: (p) => p.completedOrders, cell: (p) => p.completedOrders },
  {
    key: 'tat',
    header: 'Avg shop TAT vs contracted',
    numeric: true,
    sortValue: (p) => p.avgShopTatDays ?? -1,
    cell: (p) =>
      p.avgShopTatDays === null
        ? dash
        : `${p.avgShopTatDays} d vs ${p.contractedTatDays === null ? 'no contract' : `${p.contractedTatDays} d`}`,
  },
  { key: 'quality', header: 'Quality (manual 1-5)', numeric: true, sortValue: (p) => p.qualityRating ?? -1, cell: (p) => p.qualityRating ?? dash },
  { key: 'score', header: 'Score', numeric: true, sortValue: (p) => p.score ?? -1, cell: (p) => (p.score === null ? dash : p.score.toFixed(1)) },
  { key: 'grade', header: 'Grade', sortValue: (p) => p.grade ?? 'Z', cell: (p) => <GradeCell p={p} /> },
];

/** Supplier performance: table of all suppliers, score bar chart, formula definitions. Calculated from app data. */
export default function SupplierPerformancePanel() {
  const suppliers = useCollection('suppliers');
  const purchaseOrders = useCollection('purchaseOrders');
  const repairOrders = useCollection('repairOrders');
  const shipments = useCollection('shipments');
  const [showDef, setShowDef] = useState(false);
  const rows = useMemo(() => allSupplierPerformance({ suppliers, purchaseOrders, repairOrders, shipments }), [suppliers, purchaseOrders, repairOrders, shipments]);
  const scored = useMemo(
    () => rows.filter((r) => r.score !== null).map((r) => ({ label: r.name, score: r.score as number, grade: r.grade })).sort((a, b) => b.score - a.score),
    [rows],
  );

  return (
    <section aria-label="Supplier performance" className="dash-section">
      <div className="chart-card-head">
        <h2>Supplier performance</h2>
        <button
          type="button"
          className="btn btn-ghost"
          aria-expanded={showDef}
          aria-controls="supplier-score-def"
          onClick={() => setShowDef((v) => !v)}
        >
          <Info size={14} aria-hidden="true" /> {showDef ? 'Hide score definition' : 'How is the score calculated?'}
        </button>
      </div>
      {showDef && (
        <div id="supplier-score-def" className="panel-def" role="note">
          <p>{SUPPLIER_SCORE_DEFINITION}</p>
          <p>
            Weights: on-time delivery {SCORE_WEIGHTS.otd}, repair TAT {SCORE_WEIGHTS.tat}, quality {SCORE_WEIGHTS.quality}. Grade bands: A at {GRADE_BANDS.A}+, B at {GRADE_BANDS.B}+, C at {GRADE_BANDS.C}+, D below.
          </p>
          <p>{OTD_DEFINITION}</p>
          <p>Example: on-time 80% and quality rating 5, no completed repairs gives (80 x 40 + 100 x 30) / 70 = 88.6, grade B.</p>
        </div>
      )}
      <p className="panel-note">Calculated from app data (all time). Grades are a commercial indicator, not a qualification or approval statement. Quality is a manual buyer rating.</p>
      <DataTable
        columns={columns}
        rows={rows}
        getRowKey={(p) => p.supplierId}
        caption="Supplier performance"
        entityLabel="suppliers"
        initialPageSize={50}
        emptyTitle="No suppliers yet"
        emptyMessage="Add suppliers and complete orders to see performance."
      />
      <ChartCard
        title="Supplier scores"
        summary={scored.length === 0 ? 'No supplier has enough data for a score yet.' : `${scored.length} of ${rows.length} suppliers have a score; highest ${scored[0]?.label} at ${scored[0]?.score.toFixed(1)}.`}
        tableCaption="Supplier scores (0-100)"
        columns={[{ header: 'Supplier' }, { header: 'Score', numeric: true }, { header: 'Grade' }]}
        rows={scored.map((s) => [s.label, s.score.toFixed(1), s.grade ?? dash])}
        isEmpty={scored.length === 0}
        emptyMessage="Insufficient data: a score needs at least 3 completed orders and 2 score components."
      >
        <ResponsiveContainer width="100%" height={Math.max(180, scored.length * 30 + 40)}>
          <BarChart data={scored} layout="vertical" margin={{ top: 4, right: 40, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
            <XAxis type="number" domain={[0, 100]} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="label" width={170} tickLine={false} axisLine={false} fontSize={11} tickFormatter={shortName} />
            <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip unit="/ 100" definition={SUPPLIER_SCORE_DEFINITION} />} />
            <Bar dataKey="score" fill="var(--chart-1)" isAnimationActive={false} radius={[0, 3, 3, 0]}>
              <LabelList dataKey="score" position="right" formatter={(v: unknown) => Number(v).toFixed(1)} fill="var(--text)" fontSize={12} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </section>
  );
}
