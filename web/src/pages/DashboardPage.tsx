import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { KpiTile } from '../components/KpiTile';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge, type StatusTone } from '../components/StatusBadge';
import { OtdChart, RoStatusChart, SpendChart } from '../components/analytics/DashboardCharts';
import { fmtMoney } from '../components/analytics/format';
import { ALERT_SEVERITY_LABELS } from '../domain/labels';
import type { AlertSeverity } from '../domain/types';
import { useAlerts, useCollection, useToday } from '../hooks';
import {
  AVG_TAT_DEFINITION,
  OPEN_ROS_DEFINITION,
  OTD_DEFINITION,
  OVERDUE_DEFINITION,
  SPEND_DEFINITION,
  TOTAL_POS_DEFINITION,
  dashboardKpis,
  monthlySpend,
  roStatusDistribution,
  supplierOnTimeDelivery,
} from '../lib/kpi';
import '../components/analytics/analytics.css';

const SEVERITY_TONE: Record<AlertSeverity, StatusTone> = { CRITICAL: 'danger', WARNING: 'warning', INFO: 'info' };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Dashboard (/): six KPI tiles, top alerts and charts. All values calculated from app data. */
export default function DashboardPage() {
  const suppliers = useCollection('suppliers');
  const purchaseOrders = useCollection('purchaseOrders');
  const repairOrders = useCollection('repairOrders');
  const shipments = useCollection('shipments');
  const alerts = useAlerts();
  const today = useToday();

  const data = useMemo(() => ({ suppliers, purchaseOrders, repairOrders, shipments }), [suppliers, purchaseOrders, repairOrders, shipments]);
  const k = useMemo(() => dashboardKpis(data, today), [data, today]);
  const series = useMemo(() => monthlySpend(data, today), [data, today]);
  const statuses = useMemo(() => roStatusDistribution(data), [data]);
  const otd = useMemo(() => supplierOnTimeDelivery(data), [data]);
  const noPos = purchaseOrders.length === 0;
  const top = alerts.slice(0, 5);

  return (
    <>
      <PageHeader title="Dashboard" description="Overview of procurement, repairs and deliveries. Calculated from app data (synthetic)." />
      <p className="dash-asof">Data as of {today} (local date). Definitions are under each tile's info button.</p>
      <div className="kpi-grid dash-mt">
        <KpiTile
          label="Total POs"
          value={k.totalPos.total}
          subline={`${k.totalPos.excludingCancelled} excluding cancelled`}
          definition={TOTAL_POS_DEFINITION}
          to="/procurement"
          state={noPos ? 'empty' : 'ready'}
        />
        <KpiTile label="Open ROs" value={k.openRos} subline="Not yet received back or closed" definition={OPEN_ROS_DEFINITION} to="/repairs" />
        <KpiTile
          label="Overdue deliveries"
          value={k.overdue.total}
          subline={`${plural(k.overdue.pos, 'PO')} · ${plural(k.overdue.shipments, 'shipment')}`}
          definition={OVERDUE_DEFINITION}
          tone={k.overdue.total > 0 ? 'danger' : 'neutral'}
          to="/procurement?filter=overdue"
        />
        <KpiTile
          label="Procurement spend"
          value={fmtMoney(k.spend).replace(' USD', '')}
          unit="USD"
          subline="All time, excl. draft and cancelled"
          definition={SPEND_DEFINITION}
          to="/procurement"
          state={k.spend === 0 ? 'empty' : 'ready'}
        />
        <KpiTile
          label="Avg repair TAT"
          value={k.tat.averageDays === null ? '—' : k.tat.averageDays.toFixed(1)}
          unit="days"
          subline={`${plural(k.tat.count, 'returned RO')}, sent to returned`}
          definition={AVG_TAT_DEFINITION}
          to="/repairs"
          state={k.tat.averageDays === null ? 'empty' : 'ready'}
        />
        <KpiTile
          label="Supplier OTD"
          value={k.otd.percent === null ? '—' : k.otd.percent}
          unit="%"
          subline={`${k.otd.onTime} of ${k.otd.delivered} delivered POs on time`}
          definition={OTD_DEFINITION}
          to="/suppliers"
          state={k.otd.percent === null ? 'empty' : 'ready'}
        />
      </div>

      <div className="dash-grid">
        <section className="card" aria-labelledby="top-alerts-h">
          <h2 id="top-alerts-h">Needs attention</h2>
          {top.length === 0 ? (
            <p className="muted">No open alerts.</p>
          ) : (
            <ul className="alert-list">
              {top.map((a) => (
                <li key={a.id}>
                  <StatusBadge tone={SEVERITY_TONE[a.severity]} label={ALERT_SEVERITY_LABELS[a.severity]} />
                  <Link to="/alerts">{a.title}</Link>
                </li>
              ))}
            </ul>
          )}
          <p className="dash-mt">
            <Link to="/alerts">View all alerts ({alerts.length})</Link>
          </p>
        </section>
        <SpendChart series={series} />
        <RoStatusChart rows={statuses} />
        <OtdChart rows={otd.bySupplier} />
      </div>
    </>
  );
}
