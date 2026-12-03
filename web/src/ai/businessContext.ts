/**
 * Compact, source-labelled snapshot of the AeroTrack synthetic business data (the user's browser store) for the
 * local model: headline KPIs, top alerts and any records named in the question. No React imports.
 */
import type { Alert, DbData, IsoDate } from '../domain/types';
import { dashboardKpis } from '../lib/kpi';

export interface BusinessContext {
  text: string;
  /** Labels shown in the "Sources" list, e.g. "AeroTrack data: KPIs (computed 2026-12-03)". */
  sources: string[];
}

const NUMBER_RE = /\b(PO|RO|SH)-\d{2}-\d{4}\b/gi;

export function buildBusinessContext(db: DbData, alerts: readonly Alert[], today: IsoDate, question: string): BusinessContext {
  const lines: string[] = [];
  const sources: string[] = [];
  const k = dashboardKpis(db, today);
  lines.push(
    `Headline KPIs (computed from the synthetic data on ${today}): total purchase orders ${k.totalPos.total}; ` +
      `open repair orders ${k.openRos}; overdue deliveries ${k.overdue.total} (${k.overdue.pos} POs, ${k.overdue.shipments} shipments); ` +
      `procurement spend ${Math.round(k.spend)} USD; average repair turnaround ${k.tat.averageDays ?? 'n/a'} days; ` +
      `supplier on-time delivery ${k.otd.percent ?? 'n/a'}%. Suppliers: ${db.suppliers.length}; spare-part records: ${db.spareParts.length}; shipments: ${db.shipments.length}.`,
  );
  sources.push(`AeroTrack data: dashboard KPIs (computed ${today})`);

  if (alerts.length) {
    lines.push(`Open alerts (${alerts.length}); most urgent: ${alerts.slice(0, 4).map((a) => `${a.title} [${a.severity}]`).join('; ')}.`);
    sources.push('AeroTrack data: alerts');
  }

  const numbers = Array.from(new Set((question.match(NUMBER_RE) ?? []).map((n) => n.toUpperCase())));
  const supplierName = (id: string) => db.suppliers.find((s) => s.id === id)?.name ?? id;
  for (const n of numbers.slice(0, 3)) {
    const po = db.purchaseOrders.find((p) => p.number === n);
    const ro = db.repairOrders.find((r) => r.number === n);
    const sh = db.shipments.find((s) => s.number === n);
    if (po) lines.push(`${n}: purchase order, status ${po.status}, priority ${po.priority}, supplier ${supplierName(po.supplierId)}, promised ${po.promisedDeliveryDate ?? 'n/a'}.`);
    else if (ro) lines.push(`${n}: repair order for ${ro.partNumber} S/N ${ro.serialNumber}, status ${ro.status}, vendor ${supplierName(ro.vendorId)}, expected completion ${ro.expectedCompletionDate ?? 'n/a'}, estimated cost ${ro.estimatedCost ?? 'n/a'} USD.`);
    else if (sh) lines.push(`${n}: ${sh.direction.toLowerCase()} shipment, status ${sh.status}, customs ${sh.customsStatus}, tracking ${sh.trackingNumber ?? 'n/a'}, expected ${sh.expectedDeliveryDate ?? 'n/a'}.`);
    else continue;
    sources.push(`AeroTrack data: ${n}`);
  }
  return { text: lines.join('\n'), sources };
}
