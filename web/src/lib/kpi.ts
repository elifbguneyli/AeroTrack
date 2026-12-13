/**
 * AeroTrack v1 KPI library. Pure functions (no React); `today` is always passed in.
 * Definitions: ADR-0004 D3/D5/D6/D10/D11, workflows-and-business-rules s5, docs/07, product-requirements s4.
 * Every KPI exports its definition text (`*_DEFINITION`) for tooltips. Values are "calculated from app data".
 */
import { MIN_COMPLETED_ORDERS_FOR_SCORE } from '../domain/constants';
import {
  PO_COMPLETED_STATUSES,
  isPoOnTime,
  isPoOverdue,
  isRoOpen,
  isShipmentOverdue,
  poTotal,
  repairTatDays,
  round2,
  shopTatExclDelayDays,
} from '../domain/rules';
import type { DbData, IsoDate, PoStatus, PurchaseOrder, RepairItemType, RepairOrder, RoStatus, Supplier } from '../domain/types';
import { RO_STATUSES } from '../domain/types';

type Db<K extends keyof DbData> = { readonly [P in K]: readonly DbData[P][number][] };
export type KpiData = Db<'suppliers' | 'purchaseOrders' | 'repairOrders' | 'shipments'>;

// ----------------------------------------------------------------- definitions
export const TOTAL_POS_DEFINITION =
  'Count of all purchase orders in every status. The sub-line shows the count excluding Cancelled. Formula: count(PO).';
export const OPEN_ROS_DEFINITION =
  'Repair orders sent to the vendor and not yet received back: Sent to vendor through Repair completed (vendor-reported). Excludes Draft (not yet sent), Received back, Returned as-is, BER, Scrapped and Cancelled. Formula: count(RO where status is open and not Draft).';
export const OVERDUE_DEFINITION =
  'POs awaiting delivery (Submitted, Acknowledged, Shipped) with promised date before today, plus shipments past their expected delivery date that are not Delivered/Cancelled and not linked to a PO already counted (ADR-0004 D10).';
export const SPEND_DEFINITION =
  'Sum of PO totals in USD (USD POs at face value; other currencies at the rate fixed at submit) for Submitted, Acknowledged, Shipped, Received or Closed. Draft and Cancelled are excluded (ADR-0004 D3). POs without a stored rate are excluded and counted. Formula: sum(poTotalUsd).';
export const AVG_TAT_DEFINITION =
  'Mean of (returned date - sent date) in calendar days for repair orders Received back from vendor, 1 decimal (ADR-0004 D6, D11). Shop TAT per vendor is on the Repairs and Suppliers pages.';
export const OTD_DEFINITION =
  'Share of received/closed POs delivered on or before the originally promised date plus tolerance (AOG and Critical 0 days, Routine 2 days). Formula: on-time POs / delivered POs x 100. Open late POs are not counted until delivered.';
export const SUPPLIER_SCORE_DEFINITION =
  'Score 0-100 = weighted mean of available components, weights re-normalised: On-time delivery 40, Repair TAT 30, Quality 30. TAT score = min(100, contracted TAT / average shop TAT x 100). Quality score = (buyer rating - 1) / 4 x 100 (manual rating). Grades: A >= 90, B >= 75, C >= 60, D below. "Insufficient data" if fewer than 3 completed orders or fewer than 2 components. A commercial indicator only, not a qualification statement.';

export const SCORE_WEIGHTS = { otd: 40, tat: 30, quality: 30 } as const;
export const GRADE_BANDS = { A: 90, B: 75, C: 60 } as const;
export const MIN_SCORE_COMPONENTS = 2;

const SPEND_STATUSES: readonly PoStatus[] = ['SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED', 'RECEIVED', 'CLOSED'];

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);

// ------------------------------------------------------------------- counts
export function totalPurchaseOrders(db: Db<'purchaseOrders'>): { total: number; excludingCancelled: number } {
  return {
    total: db.purchaseOrders.length,
    excludingCancelled: db.purchaseOrders.filter((p) => p.status !== 'CANCELLED').length,
  };
}

export function openRepairOrders(db: Db<'repairOrders'>): number {
  return db.repairOrders.filter((r) => r.status !== 'DRAFT' && isRoOpen(r)).length;
}

export interface OverdueDeliveries {
  total: number;
  pos: number;
  shipments: number;
}
/** D10: overdue POs + overdue shipments not linked to an already-overdue PO. */
export function overdueDeliveries(db: Db<'purchaseOrders' | 'shipments'>, today: IsoDate): OverdueDeliveries {
  const overduePoIds = new Set(db.purchaseOrders.filter((p) => isPoOverdue(p, today)).map((p) => p.id));
  const shipments = db.shipments.filter(
    (s) => isShipmentOverdue(s, today) && !(s.purchaseOrderId && overduePoIds.has(s.purchaseOrderId)),
  ).length;
  return { total: overduePoIds.size + shipments, pos: overduePoIds.size, shipments };
}

// -------------------------------------------------------------------- spend
// Schema v2 (ADR-0011 D8, data-model s11.5): USD figures only. A non-USD record counts at the rate fixed at its
// commitment point; without a stored snapshot it is excluded and counted, never converted 1:1.
type PoUsdFields = Pick<PurchaseOrder, 'lines' | 'shippingCost' | 'currency' | 'fx'>;
type RoUsdFields = Pick<RepairOrder, 'currency' | 'quotedCost' | 'finalCost' | 'quotedFx' | 'finalFx'>;

/** PO total in USD: face value for USD, the snapshot's `amountBase` otherwise, `null` when no rate is stored. */
export function poTotalUsd(po: PoUsdFields): number | null {
  if (po.currency === 'USD') return poTotal(po);
  return po.fx ? po.fx.amountBase : null;
}
/** RO final cost in USD: face value for USD, 0 for a zero final cost, `finalFx.amountBase`, else `null`. Never mixes quoted and final. */
export function roCostUsd(ro: RoUsdFields): number | null {
  if (ro.finalCost === undefined) return null;
  if (ro.currency === 'USD' || ro.finalCost === 0) return ro.finalCost;
  return ro.finalFx ? ro.finalFx.amountBase : null;
}
/** RO exposure in USD (approved quote, final cost not yet recorded); after completion use `roCostUsd`. */
export function roCommittedUsd(ro: RoUsdFields): number | null {
  if (ro.finalCost !== undefined || ro.quotedCost === undefined) return null;
  if (ro.currency === 'USD') return ro.quotedCost;
  return ro.quotedFx ? ro.quotedFx.amountBase : null;
}

export interface SpendSummary {
  /** Sum of non-null `poTotalUsd` over SPEND_STATUSES, 2 decimals. */
  spend: number;
  /** POs in SPEND_STATUSES with no stored rate: "n POs without a stored rate are not included". */
  excludedCount: number;
}
export function procurementSpendSummary(db: Db<'purchaseOrders'>): SpendSummary {
  let sum = 0;
  let excludedCount = 0;
  for (const p of db.purchaseOrders) {
    if (!SPEND_STATUSES.includes(p.status)) continue;
    const usd = poTotalUsd(p);
    if (usd === null) excludedCount++;
    else sum += usd;
  }
  return { spend: round2(sum), excludedCount };
}
export function procurementSpend(db: Db<'purchaseOrders'>): number {
  return procurementSpendSummary(db).spend;
}

export interface MonthlySpend {
  month: string; // YYYY-MM
  spend: number;
}
/** Spend by orderDate month for the 12 months ending with the month of `today` (zero months included). USD, see above. */
export function monthlySpend(db: Db<'purchaseOrders'>, today: IsoDate, months = 12): MonthlySpend[] {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const idx = y * 12 + (m - 1) - i;
    keys.push(`${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`);
  }
  const totals = new Map(keys.map((k) => [k, 0]));
  for (const p of db.purchaseOrders) {
    const k = p.orderDate.slice(0, 7);
    if (!SPEND_STATUSES.includes(p.status) || !totals.has(k)) continue;
    const usd = poTotalUsd(p);
    if (usd !== null) totals.set(k, (totals.get(k) ?? 0) + usd);
  }
  return keys.map((month) => ({ month, spend: round2(totals.get(month) ?? 0) }));
}

// ---------------------------------------------------------------- repair TAT
export interface RepairTat {
  /** Mean calendar days sent -> returned, 1 decimal; null when no RETURNED RO has both dates. */
  averageDays: number | null;
  count: number;
}
function tatOf(ros: readonly RepairOrder[]): RepairTat {
  const days = ros.filter((r) => r.status === 'RETURNED').map(repairTatDays).filter((d): d is number => d !== undefined);
  const avg = mean(days);
  return { averageDays: avg === null ? null : round1(avg), count: days.length };
}
export function averageRepairTat(db: Db<'repairOrders'>): RepairTat {
  return tatOf(db.repairOrders);
}
export function averageRepairTatByItemType(db: Db<'repairOrders'>): Record<RepairItemType, RepairTat> {
  return {
    ENGINE: tatOf(db.repairOrders.filter((r) => r.itemType === 'ENGINE')),
    COMPONENT: tatOf(db.repairOrders.filter((r) => r.itemType === 'COMPONENT')),
  };
}

// ----------------------------------------------------------------------- OTD
export interface OnTimeDelivery {
  /** Whole-number percent; null when nothing delivered. */
  percent: number | null;
  onTime: number;
  delivered: number;
}
function otdOf(pos: readonly PurchaseOrder[]): OnTimeDelivery {
  const results = pos.map(isPoOnTime).filter((r): r is boolean => r !== undefined);
  const onTime = results.filter(Boolean).length;
  return { percent: results.length === 0 ? null : Math.round((onTime / results.length) * 100), onTime, delivered: results.length };
}
export function supplierOnTimeDelivery(
  db: Db<'suppliers' | 'purchaseOrders'>,
): { overall: OnTimeDelivery; bySupplier: Array<OnTimeDelivery & { supplierId: string; name: string }> } {
  return {
    overall: otdOf(db.purchaseOrders),
    bySupplier: db.suppliers.map((s) => ({
      supplierId: s.id,
      name: s.name,
      ...otdOf(db.purchaseOrders.filter((p) => p.supplierId === s.id)),
    })),
  };
}

// ---------------------------------------------------------------- RO status
export function roStatusDistribution(db: Db<'repairOrders'>): Array<{ status: RoStatus; count: number }> {
  return RO_STATUSES.map((status) => ({ status, count: db.repairOrders.filter((r) => r.status === status).length })).filter(
    (r) => r.count > 0,
  );
}

// ------------------------------------------------------ supplier performance
export type Grade = 'A' | 'B' | 'C' | 'D';
export interface SupplierPerformance {
  supplierId: string;
  name: string;
  otd: OnTimeDelivery;
  completedOrders: number;
  /** Mean shop TAT excluding customer delay over COMPLETED/RETURNED ROs (1 decimal), or null. */
  avgShopTatDays: number | null;
  contractedTatDays: number | null;
  tatVarianceDays: number | null;
  qualityRating: number | null;
  otdScore: number | null;
  tatScore: number | null;
  qualityScore: number | null;
  /** 0-100, 1 decimal; null when "Insufficient data". */
  score: number | null;
  grade: Grade | null;
  insufficientData: boolean;
  /** Why the score is hidden, for display. */
  insufficientReason?: string;
}

export function gradeFor(score: number): Grade {
  return score >= GRADE_BANDS.A ? 'A' : score >= GRADE_BANDS.B ? 'B' : score >= GRADE_BANDS.C ? 'C' : 'D';
}

export function supplierPerformance(db: KpiData, supplier: Supplier): SupplierPerformance {
  const otd = otdOf(db.purchaseOrders.filter((p) => p.supplierId === supplier.id));
  const tats = db.repairOrders
    .filter((r) => r.vendorId === supplier.id && (r.status === 'COMPLETED' || r.status === 'RETURNED'))
    .map(shopTatExclDelayDays)
    .filter((d): d is number => d !== undefined);
  const avgRaw = mean(tats);
  const contracted = supplier.contractedTatDays ?? null;
  const otdScore = otd.percent === null ? null : otd.percent;
  let tatScore: number | null = null;
  if (avgRaw !== null && contracted !== null && contracted > 0) tatScore = avgRaw <= 0 ? 100 : Math.min(100, (contracted / avgRaw) * 100);
  const qualityScore = supplier.qualityRating === undefined ? null : ((supplier.qualityRating - 1) / 4) * 100;

  const parts: Array<[number | null, number]> = [
    [otdScore, SCORE_WEIGHTS.otd],
    [tatScore, SCORE_WEIGHTS.tat],
    [qualityScore, SCORE_WEIGHTS.quality],
  ];
  const available = parts.filter((p): p is [number, number] => p[0] !== null);
  // same rule as domain completedOrderCount (RECEIVED/CLOSED POs + RETURNED ROs), written for readonly input
  const completedOrders =
    db.purchaseOrders.filter((p) => p.supplierId === supplier.id && PO_COMPLETED_STATUSES.includes(p.status)).length +
    db.repairOrders.filter((r) => r.vendorId === supplier.id && r.status === 'RETURNED').length;
  let reason: string | undefined;
  if (completedOrders < MIN_COMPLETED_ORDERS_FOR_SCORE) reason = `Needs ${MIN_COMPLETED_ORDERS_FOR_SCORE} completed orders (has ${completedOrders})`;
  else if (available.length < MIN_SCORE_COMPONENTS) reason = `Needs ${MIN_SCORE_COMPONENTS} score components (has ${available.length})`;
  let score: number | null = null;
  if (!reason) {
    const w = available.reduce((a, [, wt]) => a + wt, 0);
    score = round1(available.reduce((a, [v, wt]) => a + v * wt, 0) / w);
  }
  return {
    supplierId: supplier.id,
    name: supplier.name,
    otd,
    completedOrders,
    avgShopTatDays: avgRaw === null ? null : round1(avgRaw),
    contractedTatDays: contracted,
    tatVarianceDays: avgRaw === null || contracted === null ? null : round1(avgRaw - contracted),
    qualityRating: supplier.qualityRating ?? null,
    otdScore,
    tatScore: tatScore === null ? null : round1(tatScore),
    qualityScore,
    score,
    grade: score === null ? null : gradeFor(score),
    insufficientData: score === null,
    insufficientReason: reason,
  };
}

export function allSupplierPerformance(db: KpiData): SupplierPerformance[] {
  return db.suppliers.map((s) => supplierPerformance(db, s));
}

// --------------------------------------------------------------- dashboard
export interface DashboardKpis {
  totalPos: { total: number; excludingCancelled: number };
  openRos: number;
  overdue: OverdueDeliveries;
  spend: number;
  /** POs in spend statuses without a stored rate (excluded from `spend`). */
  spendExcludedCount: number;
  tat: RepairTat;
  otd: OnTimeDelivery;
}
export function dashboardKpis(db: KpiData, today: IsoDate): DashboardKpis {
  const spend = procurementSpendSummary(db);
  return {
    totalPos: totalPurchaseOrders(db),
    openRos: openRepairOrders(db),
    overdue: overdueDeliveries(db, today),
    spend: spend.spend,
    spendExcludedCount: spend.excludedCount,
    tat: averageRepairTat(db),
    otd: supplierOnTimeDelivery(db).overall,
  };
}

