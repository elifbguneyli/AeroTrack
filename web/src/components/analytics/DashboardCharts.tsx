import { Link } from 'react-router-dom';
import { Bar, BarChart, Cell, CartesianGrid, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RO_STATUS_LABELS } from '../../domain/labels';
import type { RoStatus } from '../../domain/types';
import { OTD_DEFINITION, SPEND_DEFINITION, type MonthlySpend, type OnTimeDelivery } from '../../lib/kpi';
import { ChartCard, ChartTooltip } from './ChartCard';
import { fmtMoney, fmtNum, monthLabel, shortName } from './format';
import './analytics.css';

export function SpendChart({ series }: { series: MonthlySpend[] }) {
  const data = series.map((m) => ({ label: monthLabel(m.month), spend: m.spend }));
  const peak = data.reduce((a, b) => (b.spend > a.spend ? b : a), data[0] ?? { label: '', spend: 0 });
  const isEmpty = series.every((m) => m.spend === 0);
  return (
    <ChartCard
      title="Monthly procurement spend"
      summary={isEmpty ? 'No spend in the last 12 months.' : `Spend peaked in ${peak.label} at ${fmtMoney(peak.spend)}. Last 12 months by order date; draft and cancelled POs excluded.`}
      tableCaption="Procurement spend by order month, USD"
      columns={[{ header: 'Month' }, { header: 'Spend (USD)', numeric: true }]}
      rows={data.map((d) => [d.label, fmtNum(d.spend)])}
      isEmpty={isEmpty}
      emptyMessage="Add purchase orders to see spend."
      footer={<Link to="/procurement">View purchase orders</Link>}
    >
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--border-strong)' }} interval="preserveStartEnd" minTickGap={8} angle={-40} textAnchor="end" height={48} fontSize={11} />
          <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip unit="USD" definition={SPEND_DEFINITION} />} />
          <Bar dataKey="spend" fill="var(--chart-1)" isAnimationActive={false} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function RoStatusChart({ rows }: { rows: Array<{ status: RoStatus; count: number }> }) {
  const data = rows.map((r) => ({ label: RO_STATUS_LABELS[r.status], count: r.count }));
  const total = rows.reduce((a, r) => a + r.count, 0);
  return (
    <ChartCard
      title="Repair orders by status"
      summary={total === 0 ? 'No repair orders.' : `${total} repair orders across ${rows.length} statuses.`}
      tableCaption="Repair orders by status"
      columns={[{ header: 'Status' }, { header: 'Repair orders', numeric: true }]}
      rows={data.map((d) => [d.label, d.count])}
      isEmpty={total === 0}
      emptyMessage="Add repair orders to see their status mix."
      footer={<Link to="/repairs">View repair orders</Link>}
    >
      <ResponsiveContainer width="100%" height={Math.max(180, data.length * 32 + 24)}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 32, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="label" width={170} tickLine={false} axisLine={false} fontSize={11} tickFormatter={shortName} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip unit="repair orders" />} />
          <Bar dataKey="count" fill="var(--chart-1)" isAnimationActive={false} radius={[0, 3, 3, 0]}>
            <LabelList dataKey="count" position="right" fill="var(--text)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export type SupplierOtdRow = OnTimeDelivery & { supplierId: string; name: string };

export function OtdChart({ rows, target }: { rows: SupplierOtdRow[]; target?: number }) {
  const data = rows
    .filter((r) => r.percent !== null)
    .map((r) => ({ label: r.name, percent: r.percent as number, delivered: r.delivered }))
    .sort((a, b) => b.percent - a.percent || a.label.localeCompare(b.label));
  const below = target === undefined ? [] : data.filter((d) => d.percent < target);
  return (
    <ChartCard
      title="Supplier on-time delivery %"
      summary={
        data.length === 0
          ? 'No delivered purchase orders yet.'
          : `${data.length} suppliers with deliveries; best ${data[0]?.label} at ${data[0]?.percent}%.${target === undefined ? '' : ` ${below.length} below the ${target}% target.`}`
      }
      tableCaption="On-time delivery by supplier (received/closed POs)"
      columns={[{ header: 'Supplier' }, { header: 'On-time %', numeric: true }, { header: 'Delivered POs', numeric: true }, ...(target === undefined ? [] : [{ header: 'Target' }])]}
      rows={data.map((d) => [d.label, `${d.percent}%`, d.delivered, ...(target === undefined ? [] : [d.percent < target ? 'Below target' : 'Met'])])}
      isEmpty={data.length === 0}
      emptyMessage="Receive purchase orders to see on-time delivery."
      footer={
        <>
          {target !== undefined && below.length > 0 && <p className="panel-note">Below target: {below.map((b) => b.label).join(', ')}.</p>}
          <Link to="/suppliers">View supplier performance</Link>
        </>
      }
    >
      <ResponsiveContainer width="100%" height={Math.max(200, data.length * 30 + 40)}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 40, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="label" width={170} tickLine={false} axisLine={false} fontSize={11} tickFormatter={shortName} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip unit="%" definition={OTD_DEFINITION} />} />
          {target !== undefined && <ReferenceLine x={target} stroke="var(--text-muted)" strokeDasharray="4 3" label={{ value: `Target ${target}%`, position: 'top', fill: 'var(--text-muted)', fontSize: 11 }} />}
          <Bar dataKey="percent" isAnimationActive={false} radius={[0, 3, 3, 0]} fill="var(--chart-1)">
            {data.map((d) => (
              <Cell key={d.label} fill={target !== undefined && d.percent < target ? 'var(--chart-6)' : 'var(--chart-1)'} />
            ))}
            <LabelList dataKey="percent" position="right" formatter={(v: unknown) => `${String(v)}%`} fill="var(--text)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
