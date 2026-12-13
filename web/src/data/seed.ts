/**
 * Deterministic synthetic seed (docs/data-model.md section 7, adapted to the BA status sets per ADR-0004 D1 and the
 * review decisions). Relative records use `today +/- offset`; docs/11 scenario records keep their absolute 2026 dates.
 * Requires `today` on or after 2026-04-07 (scenario history must not be in the future). Same `today` => identical output.
 * Synthetic only: SYN- part numbers, XX-SYN registrations, example.com emails, fictional companies.
 */
import { addDays } from '../domain/dates';
import type {
  ActivityLogEntry,
  ConditionCode,
  DbState,
  DocumentType,
  EntityType,
  IsoDate,
  IsoDateTime,
  PartDocument,
  PartStatus,
  FxSnapshot,
  Priority,
  PurchaseOrder,
  PurchaseOrderLine,
  RepairOrder,
  Shipment,
  SparePart,
  Supplier,
} from '../domain/types';
import { DEMO_ACTOR, SCHEMA_VERSION } from '../domain/types';
import { PO_STATUS_LABELS, RO_STATUS_LABELS, SHIPMENT_STATUS_LABELS } from '../domain/labels';
import { round2 } from '../domain/rules';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEED_PRNG = 20260302;
export const SEED_MIN_TODAY: IsoDate = '2026-04-07';

const at = (date: IsoDate, hhmm = '09:00'): IsoDateTime => `${date}T${hhmm}:00.000Z`;
const pad4 = (n: number) => String(n).padStart(4, '0');

export function generateSeed(today: IsoDate, nowIso?: IsoDateTime): DbState {
  const rnd = mulberry32(SEED_PRNG);
  const d = (n: number): IsoDate => addDays(today, n);
  const jitter = (base: number, pct = 0.08) => round2(base * (1 + (rnd() - 0.5) * 2 * pct));
  const counters: Record<string, number> = {};
  const nextNo = (prefix: 'PO' | 'RO' | 'SH', date: IsoDate) => {
    const yy = date.slice(2, 4);
    const key = `${prefix}-${yy}`;
    let n = (counters[key] ?? 0) + 1;
    // never collide with scenario numbers
    while ((prefix === 'PO' && yy === '26' && n === 318) || (prefix === 'RO' && yy === '26' && n === 127) || (prefix === 'SH' && yy === '26' && [101, 109, 144].includes(n))) n++;
    counters[key] = n;
    return `${prefix}-${yy}-${pad4(n)}`;
  };
  let docSeq = 55200;
  const docRef = (kind: 'FAA' | 'F1' | 'COC' | 'WO') => {
    docSeq += 17;
    return kind === 'FAA' ? `SYN-8130-${docSeq}` : kind === 'F1' ? `SYN-F1-${docSeq}` : kind === 'COC' ? `SYN-COC-${docSeq}` : `SYN-WO-${docSeq}`;
  };
  let lineSeq = 0;
  let docIdSeq = 0;

  // ------------------------------------------------------------ suppliers
  const sup = (n: number, s: Omit<Supplier, 'id' | 'number' | 'createdAt' | 'updatedAt'>): Supplier => ({
    id: `sup_seed${pad4(n)}`,
    number: `SUP-${pad4(n)}`,
    createdAt: at(d(-200 - n)),
    updatedAt: at(d(-200 - n)),
    ...s,
  });
  const suppliers: Supplier[] = [
    sup(1, { name: 'Mainline Aero Parts GmbH (fictional)', type: 'DISTRIBUTOR', approvalStatus: 'APPROVED', country: 'DE', city: 'Frankfurt', contactName: 'Lena Vogt', contactEmail: 'lena.v@example.com', contactPhone: '+00 000 0000 001', certifications: 'ASA-100; AS9120 (synthetic)', qualityRating: 5 }),
    sup(2, { name: 'Atlantic Rotables Exchange Inc. (fictional)', type: 'DISTRIBUTOR', approvalStatus: 'APPROVED', country: 'US', city: 'Miami', contactName: 'Marcus Hale', contactEmail: 'marcus.h@example.com', contactPhone: '+00 000 0000 002', qualityRating: 4 }),
    sup(3, { name: 'QuickParts Trading (fictional)', type: 'DISTRIBUTOR', approvalStatus: 'CONDITIONAL', approvalNotes: 'Consumables only', country: 'GB', city: 'Manchester', contactName: 'Rhys Calder', contactEmail: 'rhys.c@example.com', contactPhone: '+00 000 0000 003', qualityRating: 3 }),
    sup(4, { name: 'Bayou Fluid Power Overhaul LLC (fictional)', type: 'REPAIR_STATION', approvalStatus: 'APPROVED', country: 'US', city: 'Houston', contactName: 'Dana Ruiz', contactEmail: 'dana.r@example.com', contactPhone: '+00 000 0000 004', certifications: 'FAA Part 145; EASA Part-145 (synthetic)', contractedTatDays: 21, qualityRating: 4 }),
    sup(5, { name: 'Kestrel Turbine Services Ltd (fictional)', type: 'REPAIR_STATION', approvalStatus: 'APPROVED', country: 'GB', city: 'Derby', contactName: 'Priya Nair', contactEmail: 'priya.n@example.com', contactPhone: '+00 000 0000 005', certifications: 'Engine overhaul (synthetic)', contractedTatDays: 90, qualityRating: 4 }),
    sup(6, { name: 'Anatolia Avionics Repair A.Ş. (fictional)', type: 'REPAIR_STATION', approvalStatus: 'APPROVED', country: 'TR', city: 'Izmir', contactName: 'Ayla Demir', contactEmail: 'ayla.d@example.com', contactPhone: '+00 000 0000 006', contractedTatDays: 14, qualityRating: 5 }),
    sup(7, { name: 'Lumen Aerostructures SAS (fictional)', type: 'OEM', approvalStatus: 'APPROVED', country: 'FR', city: 'Toulouse', contactName: 'Hugo Lenoir', contactEmail: 'hugo.l@example.com', contactPhone: '+00 000 0000 007', contractedTatDays: 30, qualityRating: 4 }),
    sup(8, { name: 'Tidewater Aero Supply Pte. Ltd. (fictional)', type: 'DISTRIBUTOR', approvalStatus: 'PENDING', approvalNotes: 'Approval review in progress', country: 'SG', city: 'Singapore', contactName: 'Mei Tan', contactEmail: 'mei.t@example.com', contactPhone: '+00 000 0000 008', qualityRating: 2 }),
    sup(9, { name: 'Bluewing Air Logistics BV (fictional)', type: 'LOGISTICS', approvalStatus: 'APPROVED', country: 'NL', city: 'Amsterdam', contactName: 'Jonas de Vries', contactEmail: 'jonas.v@example.com', contactPhone: '+00 000 0000 009', qualityRating: 4 }),
    sup(10, { name: 'Cobalt Precision Bearings Inc. (fictional)', type: 'OEM', approvalStatus: 'SUSPENDED', approvalNotes: 'Suspended pending corrective action (synthetic)', country: 'US', city: 'Cleveland', contactName: 'Eli Brandt', contactEmail: 'eli.b@example.com', contactPhone: '+00 000 0000 010', qualityRating: 2 }),
    sup(11, { name: 'Skyline Express Cargo Ltd (fictional)', type: 'LOGISTICS', approvalStatus: 'APPROVED', country: 'GB', city: 'London', contactName: 'Nora Whitfield', contactEmail: 'nora.w@example.com', contactPhone: '+00 000 0000 011', qualityRating: 3 }),
  ];
  const S = (n: number) => `sup_seed${pad4(n)}`;
  const BLUEWING = suppliers[8]!.name;
  const SKYLINE = suppliers[10]!.name;

  // ------------------------------------------------------------ catalogue
  const CAT = {
    pump: { pn: 'SYN-HP-30421-03', desc: 'Engine-driven hydraulic pump', price: 36900, fam: 'HP' },
    filter: { pn: 'SYN-HP-31577-01', desc: 'Hydraulic filter module', price: 1850, fam: 'HP' },
    fcv: { pn: 'SYN-FCV-20418-02', desc: 'Fuel control valve', price: 12400, fam: 'FCV' },
    flow: { pn: 'SYN-FCV-20519-01', desc: 'Flow control valve', price: 8900, fam: 'FCV' },
    fdiu: { pn: 'SYN-AVN-55120-04', desc: 'Flight data interface unit', price: 22750, fam: 'AVN' },
    dcp: { pn: 'SYN-AVN-55233-02', desc: 'Display control panel', price: 7400, fam: 'AVN' },
    steer: { pn: 'SYN-LG-71008-05', desc: 'Nose gear steering actuator', price: 41200, fam: 'LG' },
    brake: { pn: 'SYN-BRK-81115-02', desc: 'Brake assembly', price: 18900, fam: 'BRK' },
    apu: { pn: 'SYN-APU-62010-01', desc: 'APU starter-generator', price: 31500, fam: 'APU' },
    oring: { pn: 'SYN-SEAL-90012-01', desc: 'O-ring seal kit', price: 85, fam: 'SEAL' },
    gasket: { pn: 'SYN-SEAL-90044-03', desc: 'Gasket set', price: 120, fam: 'SEAL' },
    fastener: { pn: 'SYN-SEAL-90077-02', desc: 'Fastener kit', price: 45, fam: 'SEAL' },
  } as const;
  type CatKey = keyof typeof CAT;
  const CONSUMABLE: CatKey[] = ['oring', 'gasket', 'fastener'];

  // ------------------------------------------------------------ purchase orders
  const pos: PurchaseOrder[] = [];
  const mkLines = (items: [CatKey, number, ConditionCode?][]): PurchaseOrderLine[] =>
    items.map(([k, qty, cond]) => ({
      id: `pol_seed${pad4(++lineSeq)}`,
      partNumber: CAT[k].pn,
      description: CAT[k].desc,
      quantity: qty,
      unitPrice: k === 'pump' ? 36900 : jitter(CAT[k].price),
      condition: cond ?? (CONSUMABLE.includes(k) ? 'NE' : 'OH'),
    }));
  interface PoSpec {
    sup: number;
    status: PurchaseOrder['status'];
    prio: Priority;
    order: number;
    promised: number;
    actual?: number;
    lines: [CatKey, number, ConditionCode?][];
    ship?: number;
    ac?: string;
    reason?: string;
  }
  const poId: string[] = [];
  const addPo = (s: PoSpec) => {
    const orderDate = d(s.order);
    const promised = d(s.promised);
    const n = pos.length + 1;
    const submitted = s.status !== 'DRAFT' && s.status !== 'CANCELLED';
    const lastTs = (): IsoDateTime => {
      if (s.status === 'CLOSED') return at(addDays(d(s.actual as number), 3), '15:00');
      if (s.status === 'RECEIVED') return at(d(s.actual as number), '14:00');
      if (s.status === 'SHIPPED') return at(addDays(orderDate, 4), '10:00');
      if (s.status === 'ACKNOWLEDGED') return at(addDays(orderDate, 2), '11:00');
      if (s.status === 'SUBMITTED') return at(addDays(orderDate, 1), '09:00');
      if (s.status === 'CANCELLED') return at(addDays(orderDate, 3), '13:00');
      return at(orderDate, '08:00');
    };
    const po: PurchaseOrder = {
      id: `po_seed${pad4(n)}`,
      number: nextNo('PO', orderDate),
      supplierId: S(s.sup),
      status: s.status,
      priority: s.prio,
      orderDate,
      promisedDeliveryDate: promised,
      currency: 'USD',
      lines: mkLines(s.lines),
      shippingCost: s.prio === 'AOG' ? jitter(1450, 0.2) : s.prio === 'CRITICAL' ? jitter(620, 0.2) : undefined,
      createdAt: at(orderDate, '08:00'),
      updatedAt: lastTs(),
    };
    if (s.ac) po.aircraftRef = s.ac;
    if (po.shippingCost === undefined) delete po.shippingCost;
    if (submitted) {
      po.submittedAt = at(addDays(orderDate, 1), '09:00');
      po.originalPromisedDate = promised;
    }
    if (['ACKNOWLEDGED', 'SHIPPED', 'RECEIVED', 'CLOSED'].includes(s.status)) po.acknowledgedAt = at(addDays(orderDate, 2), '11:00');
    if (['SHIPPED', 'RECEIVED', 'CLOSED'].includes(s.status)) po.shippedAt = at(addDays(orderDate, 4), '10:00');
    if (s.status === 'RECEIVED' || s.status === 'CLOSED') {
      po.actualDeliveryDate = d(s.actual as number);
      po.receivedAt = at(po.actualDeliveryDate, '14:00');
    }
    if (s.status === 'CLOSED') po.closedAt = at(addDays(po.actualDeliveryDate as string, 3), '15:00');
    if (s.status === 'CANCELLED') {
      po.cancelledAt = at(addDays(orderDate, 3), '13:00');
      po.cancelReason = s.reason ?? 'Requirement withdrawn (synthetic)';
    }
    pos.push(po);
    poId.push(po.id);
    return po;
  };

  // scenario PO (docs/11)
  pos.push({
    id: 'po_scn0318',
    number: 'PO-26-0318',
    supplierId: S(1),
    status: 'RECEIVED',
    priority: 'AOG',
    orderDate: '2026-03-02',
    promisedDeliveryDate: '2026-03-03',
    originalPromisedDate: '2026-03-03',
    actualDeliveryDate: '2026-03-03',
    currency: 'USD',
    lines: [{ id: 'pol_scn0318a', partNumber: 'SYN-HP-30421-03', description: 'Engine-driven hydraulic pump', quantity: 1, unitPrice: 36900, condition: 'OH' }],
    shippingCost: 1450,
    aircraftRef: 'XX-SYN07',
    submittedAt: '2026-03-02T09:10:00.000Z',
    acknowledgedAt: '2026-03-02T10:00:00.000Z',
    shippedAt: '2026-03-02T14:00:00.000Z',
    receivedAt: '2026-03-03T16:00:00.000Z',
    createdAt: '2026-03-02T08:50:00.000Z',
    updatedAt: '2026-03-03T16:00:00.000Z',
  });

  // completed (RECEIVED x5 more, CLOSED x7): offsets relative to today
  addPo({ sup: 1, status: 'RECEIVED', prio: 'CRITICAL', order: -60, promised: -48, actual: -48, lines: [['fcv', 1]], ac: 'XX-SYN03' });
  addPo({ sup: 1, status: 'CLOSED', prio: 'ROUTINE', order: -100, promised: -80, actual: -79, lines: [['dcp', 2], ['gasket', 40]] });
  addPo({ sup: 1, status: 'CLOSED', prio: 'ROUTINE', order: -118, promised: -100, actual: -101, lines: [['oring', 100], ['fastener', 150]] });
  addPo({ sup: 2, status: 'RECEIVED', prio: 'ROUTINE', order: -45, promised: -30, actual: -26, lines: [['steer', 1]] }); // late 4 d
  addPo({ sup: 2, status: 'RECEIVED', prio: 'ROUTINE', order: -34, promised: -20, actual: -14, lines: [['brake', 2]] }); // late 6 d
  addPo({ sup: 2, status: 'CLOSED', prio: 'CRITICAL', order: -90, promised: -75, actual: -76, lines: [['fdiu', 1]], ac: 'XX-SYN11' });
  addPo({ sup: 2, status: 'CLOSED', prio: 'ROUTINE', order: -110, promised: -95, actual: -95, lines: [['apu', 1]] });
  addPo({ sup: 3, status: 'RECEIVED', prio: 'ROUTINE', order: -25, promised: -15, actual: -16, lines: [['oring', 60], ['gasket', 30]] });
  addPo({ sup: 3, status: 'CLOSED', prio: 'ROUTINE', order: -115, promised: -105, actual: -104, lines: [['fastener', 200]] });
  addPo({ sup: 7, status: 'CLOSED', prio: 'ROUTINE', order: -104, promised: -84, actual: -83, lines: [['flow', 2]] });
  addPo({ sup: 7, status: 'CLOSED', prio: 'ROUTINE', order: -120, promised: -98, actual: -99, lines: [['filter', 4]] });
  addPo({ sup: 7, status: 'RECEIVED', prio: 'ROUTINE', order: -40, promised: -22, actual: -21, lines: [['filter', 3], ['oring', 20]] });
  // draft
  addPo({ sup: 1, status: 'DRAFT', prio: 'ROUTINE', order: -1, promised: 25, lines: [['dcp', 1]] });
  addPo({ sup: 8, status: 'DRAFT', prio: 'ROUTINE', order: -2, promised: 30, lines: [['oring', 40]] });
  addPo({ sup: 2, status: 'DRAFT', prio: 'CRITICAL', order: -1, promised: 40, lines: [['flow', 1], ['filter', 2]] });
  // submitted
  addPo({ sup: 2, status: 'SUBMITTED', prio: 'ROUTINE', order: -4, promised: 10, lines: [['fdiu', 1]] });
  addPo({ sup: 3, status: 'SUBMITTED', prio: 'ROUTINE', order: -3, promised: 14, lines: [['gasket', 80]] });
  addPo({ sup: 7, status: 'SUBMITTED', prio: 'ROUTINE', order: -9, promised: 5, lines: [['flow', 1]] });
  addPo({ sup: 8, status: 'SUBMITTED', prio: 'ROUTINE', order: -2, promised: 20, lines: [['fastener', 120], ['oring', 60]] });
  // acknowledged: 3 overdue (AOG d-3, d-9, d-15), 2 due soon (d+2, d+6)
  addPo({ sup: 1, status: 'ACKNOWLEDGED', prio: 'AOG', order: -14, promised: -3, lines: [['apu', 1]], ac: 'XX-SYN03' });
  addPo({ sup: 2, status: 'ACKNOWLEDGED', prio: 'CRITICAL', order: -25, promised: -9, lines: [['brake', 1]], ac: 'XX-SYN11' });
  addPo({ sup: 7, status: 'ACKNOWLEDGED', prio: 'ROUTINE', order: -35, promised: -15, lines: [['filter', 2]] });
  addPo({ sup: 1, status: 'ACKNOWLEDGED', prio: 'CRITICAL', order: -10, promised: 2, lines: [['fcv', 1]] });
  addPo({ sup: 3, status: 'ACKNOWLEDGED', prio: 'ROUTINE', order: -12, promised: 6, lines: [['oring', 50]] });
  // shipped
  addPo({ sup: 2, status: 'SHIPPED', prio: 'ROUTINE', order: -22, promised: -5, lines: [['dcp', 2]] });
  addPo({ sup: 7, status: 'SHIPPED', prio: 'AOG', order: -8, promised: 1, lines: [['steer', 1]], ac: 'XX-SYN07' });
  addPo({ sup: 1, status: 'SHIPPED', prio: 'ROUTINE', order: -13, promised: 12, lines: [['flow', 2]] });
  // cancelled
  addPo({ sup: 3, status: 'CANCELLED', prio: 'ROUTINE', order: -50, promised: -30, lines: [['gasket', 25]] });
  const P = (n: number) => pos[n]!; // index in pos[] (0 = scenario)
  // handy index map by position (documented by comments above)
  const PO_ACK_AOG = P(21),
    PO_SHIP_OVERDUE = P(26),
    PO_SHIP_AOG = P(27),
    PO_SHIP_LATE = P(28),
    PO_ACK_SOON = P(24),
    PO_RECV_LATE = P(4);

  // ------------------------------------------------------------ repair orders & spare parts
  const ros: RepairOrder[] = [];
  const parts: SparePart[] = [];
  let snSeq = 1100;
  const snFor = (fam: string) => `SYN-${fam}-${++snSeq + (rnd() < 0.5 ? 0 : 0)}`;
  const mkDocs = (kinds: ('FAA' | 'F1' | 'COC' | 'WO')[], issue: IsoDate): PartDocument[] =>
    kinds.map((k) => {
      const ref = docRef(k);
      const type: DocumentType = k === 'FAA' ? 'FAA_8130_3' : k === 'F1' ? 'EASA_FORM_1' : k === 'COC' ? 'COC' : 'WORK_ORDER';
      return { id: `doc_seed${pad4(++docIdSeq)}`, type, reference: ref, issueDate: issue, ...(k === 'FAA' || k === 'F1' ? { issuer: 'Synthetic repair shop XX.145.SYN01' } : {}) };
    });

  interface PartSpec {
    key: CatKey;
    status: PartStatus;
    serialized: boolean;
    cond: ConditionCode;
    qty?: number;
    docs: ('FAA' | 'F1' | 'COC' | 'WO')[];
    loc: string;
    ac?: string;
    notes?: string;
    age: number;
    sn?: string;
    unitCost?: number;
    id?: string;
  }
  const addPart = (s: PartSpec): SparePart => {
    const c = CAT[s.key];
    const n = parts.length + 1;
    const created = d(-s.age);
    const p: SparePart = {
      id: s.id ?? `sp_seed${pad4(n)}`,
      partNumber: c.pn,
      isSerialized: s.serialized,
      description: c.desc,
      quantity: s.serialized ? 1 : (s.qty ?? 10),
      unitOfMeasure: 'EA',
      condition: s.cond,
      location: s.loc,
      status: s.status,
      documents: mkDocs(s.docs, addDays(created, -1)),
      unitCost: s.unitCost ?? jitter(c.price),
      createdAt: at(created, '08:00'),
      updatedAt: at(created, '08:00'),
    };
    if (s.serialized) p.serialNumber = s.sn ?? snFor(c.fam);
    else p.batchNumber = `LOT-SYN-${created.slice(0, 4)}${created.slice(5, 7)}-${String((n % 20) + 1).padStart(2, '0')}`;
    if (c.fam === 'HP') p.ataChapter = '29';
    else if (c.fam === 'FCV') p.ataChapter = '28';
    else if (c.fam === 'AVN') p.ataChapter = '31';
    else if (c.fam === 'LG') p.ataChapter = '32';
    else if (c.fam === 'BRK') p.ataChapter = '32';
    else if (c.fam === 'APU') p.ataChapter = '49';
    if (s.ac) p.aircraftRef = s.ac;
    if (s.notes) p.notes = s.notes;
    parts.push(p);
    return p;
  };

  // scenario parts
  parts.push({
    id: 'sp_scn1187',
    partNumber: 'SYN-HP-30421-03',
    isSerialized: true,
    serialNumber: 'SYN-HP-1187',
    description: 'Engine-driven hydraulic pump',
    ataChapter: '29',
    quantity: 1,
    unitOfMeasure: 'EA',
    condition: 'OH',
    location: 'IST-R-04-B',
    status: 'IN_STOCK',
    documents: [
      { id: 'doc_scn0001', type: 'FAA_8130_3', reference: 'SYN-8130-55190', issueDate: '2026-04-01' },
      { id: 'doc_scn0002', type: 'WORK_ORDER', reference: 'SYN-WO-55190' },
    ],
    unitCost: 14700,
    createdAt: '2026-04-07T09:10:03.000Z',
    updatedAt: '2026-04-07T09:10:03.000Z',
  });
  parts.push({
    id: 'sp_scn2290',
    partNumber: 'SYN-HP-30421-03',
    isSerialized: true,
    serialNumber: 'SYN-HP-2290',
    description: 'Engine-driven hydraulic pump',
    ataChapter: '29',
    quantity: 1,
    unitOfMeasure: 'EA',
    condition: 'OH',
    location: 'XX-SYN07',
    status: 'INSTALLED',
    documents: [{ id: 'doc_scn0003', type: 'EASA_FORM_1', reference: 'SYN-F1-77812', issueDate: '2026-03-03' }],
    unitCost: 36900,
    aircraftRef: 'XX-SYN07',
    createdAt: '2026-03-03T16:00:00.000Z',
    updatedAt: '2026-03-03T16:00:00.000Z',
  });

  interface RoSpec {
    key?: CatKey; // component catalogue entry
    engine?: { pn: string; desc: string; sn: string };
    vendor: number;
    status: RepairOrder['status'];
    prio: Priority;
    sent?: number;
    recv?: number;
    quoteRecv?: number;
    quoteAppr?: number;
    expected: number;
    completed?: number;
    returned?: number;
    closed?: number;
    removal?: number;
    est: number;
    quoted?: number;
    final?: number;
    outcome?: RepairOrder['outcome'];
    reason?: string;
    tat: number;
    removalReason: string;
    link?: PartSpec; // creates an inventory record linked to the RO
    warranty?: boolean;
  }
  const addRo = (s: RoSpec): RepairOrder => {
    const n = ros.length + 1;
    const c = s.key ? CAT[s.key] : undefined;
    const pn = s.engine ? s.engine.pn : c!.pn;
    const sn = s.engine ? s.engine.sn : snFor(c!.fam);
    const anchor = s.sent !== undefined ? d(s.sent) : d(-1);
    let sparePartId: string | undefined;
    if (s.link) {
      const part = addPart({ ...s.link, key: s.key!, sn, serialized: true });
      sparePartId = part.id;
    }
    const ro: RepairOrder = {
      id: `ro_seed${pad4(n)}`,
      number: nextNo('RO', anchor),
      itemType: s.engine ? 'ENGINE' : 'COMPONENT',
      partNumber: pn,
      serialNumber: sn,
      description: s.engine ? s.engine.desc : c!.desc,
      vendorId: S(s.vendor),
      status: s.status,
      priority: s.prio,
      workscope: s.engine ? 'Shop visit — overhaul as required per manual' : 'Repair/overhaul as required per CMM',
      removalReason: s.removalReason,
      expectedCompletionDate: d(s.expected),
      contractedTatDays: s.tat,
      currency: 'USD',
      estimatedCost: s.est,
      createdAt: at(d(s.removal ?? s.sent ?? -1), '08:00'),
      updatedAt: at(d(s.returned ?? s.completed ?? s.closed ?? s.quoteAppr ?? s.quoteRecv ?? s.recv ?? s.sent ?? -1), '15:00'),
    };
    if (sparePartId) ro.sparePartId = sparePartId;
    if (s.removal !== undefined) ro.removalDate = d(s.removal);
    if (s.sent !== undefined) ro.sentDate = d(s.sent);
    if (s.recv !== undefined) ro.vendorReceivedDate = d(s.recv);
    if (s.quoteRecv !== undefined) ro.quoteReceivedDate = d(s.quoteRecv);
    if (s.quoteAppr !== undefined) ro.quoteApprovedDate = d(s.quoteAppr);
    if (s.completed !== undefined) ro.completedDate = d(s.completed);
    if (s.returned !== undefined) ro.returnedDate = d(s.returned);
    if (s.closed !== undefined) ro.closedDate = d(s.closed);
    if (s.quoted !== undefined) ro.quotedCost = s.quoted;
    if (s.final !== undefined) ro.finalCost = s.final;
    if (s.outcome) ro.outcome = s.outcome;
    if (s.reason) ro.closeReason = s.reason;
    if (s.warranty) ro.isWarrantyClaim = true;
    ros.push(ro);
    return ro;
  };
  const atVendor = (vendor: number, age: number, cond: ConditionCode = 'AR'): PartSpec => ({
    key: 'pump',
    status: 'AT_REPAIR',
    serialized: true,
    cond,
    docs: [],
    loc: `At vendor SUP-${pad4(vendor)}`,
    age,
  });

  // scenario RO (docs/11) -- RETURNED, absolute dates
  ros.push({
    id: 'ro_scn0127',
    number: 'RO-26-0127',
    itemType: 'COMPONENT',
    partNumber: 'SYN-HP-30421-03',
    serialNumber: 'SYN-HP-1187',
    description: 'Engine-driven hydraulic pump',
    sparePartId: 'sp_scn1187',
    vendorId: S(4),
    status: 'RETURNED',
    priority: 'ROUTINE',
    workscope: 'Repair/overhaul as required per CMM',
    removalReason: 'Low output pressure — fault confirmed',
    removalDate: '2026-03-02',
    sentDate: '2026-03-05',
    vendorReceivedDate: '2026-03-09',
    quoteReceivedDate: '2026-03-13',
    quoteApprovedDate: '2026-03-18',
    expectedCompletionDate: '2026-03-30',
    completedDate: '2026-04-01',
    returnedDate: '2026-04-07',
    contractedTatDays: 21,
    currency: 'USD',
    estimatedCost: 16000,
    quotedCost: 14700,
    finalCost: 14700,
    outcome: 'OVERHAULED',
    aircraftRef: 'XX-SYN07',
    createdAt: '2026-03-02T09:00:00.000Z',
    updatedAt: '2026-04-07T09:10:03.000Z',
  });

  // RETURNED (history, relative)
  const ret = (vendor: number, key: CatKey, sent: number, shop: number, tat: number, est: number, outcome: RepairOrder['outcome'] = 'REPAIRED') => {
    const recv = sent + 4;
    const completed = recv + shop;
    return addRo({ key, vendor, status: 'RETURNED', prio: 'ROUTINE', sent, recv, quoteRecv: recv + 3, quoteAppr: recv + 5, expected: recv + tat, completed, returned: completed + 4, est, quoted: round2(est * 0.9), final: round2(est * 0.9), outcome, tat, removalReason: 'Removed for scheduled shop visit (synthetic)', removal: sent - 3 });
  };
  ret(4, 'fcv', -90, 14, 21, 9000);
  ret(4, 'flow', -75, 18, 21, 7800, 'OVERHAULED');
  ret(6, 'fdiu', -100, 12, 14, 15000);
  ret(6, 'dcp', -85, 10, 14, 5200, 'INSPECTED_TESTED');
  ret(6, 'dcp', -70, 13, 14, 6100);
  addRo({ engine: { pn: 'SYN-ENG-40001-02', desc: 'Turbofan engine (synthetic)', sn: 'SYN-ENG-0412' }, vendor: 5, status: 'RETURNED', prio: 'ROUTINE', sent: -170, recv: -166, quoteRecv: -150, quoteAppr: -147, expected: -166 + 90, completed: -166 + 96, returned: -62, est: 2800000, quoted: 3100000, final: 3100000, outcome: 'OVERHAULED', tat: 90, removalReason: 'Scheduled shop visit (synthetic)', removal: -175 });
  // component pipeline
  addRo({ key: 'fcv', vendor: 6, status: 'DRAFT', prio: 'ROUTINE', expected: 20, est: 8000, tat: 14, removalReason: 'Removed for suspected leak (synthetic)' });
  addRo({ key: 'pump', vendor: 4, status: 'SENT_TO_VENDOR', prio: 'CRITICAL', sent: -4, expected: 3, est: 15000, tat: 21, removalReason: 'Low output pressure (synthetic)', removal: -6, link: atVendor(4, 8) });
  addRo({ key: 'fdiu', vendor: 6, status: 'RECEIVED_BY_VENDOR', prio: 'ROUTINE', sent: -8, recv: -3, expected: 9, est: 14000, tat: 14, removalReason: 'Intermittent fault (synthetic)', link: atVendor(6, 12) });
  addRo({ key: 'steer', vendor: 4, status: 'UNDER_EVALUATION', prio: 'ROUTINE', sent: -14, recv: -10, quoteRecv: -4, expected: 8, est: 30000, quoted: 28400, tat: 21, removalReason: 'Excess play found (synthetic)', link: atVendor(4, 16) });
  addRo({ engine: { pn: 'SYN-ENG-40001-02', desc: 'Turbofan engine (synthetic)', sn: 'SYN-ENG-0455' }, vendor: 5, status: 'UNDER_EVALUATION', prio: 'ROUTINE', sent: -30, recv: -25, expected: 65, est: 1900000, tat: 90, removalReason: 'Performance deterioration (synthetic)', removal: -34 });
  addRo({ key: 'brake', vendor: 6, status: 'QUOTE_APPROVED', prio: 'ROUTINE', sent: -22, recv: -18, quoteRecv: -14, quoteAppr: -11, expected: 4, est: 20000, quoted: 17600, tat: 14, removalReason: 'Wear limit reached (synthetic)', link: atVendor(6, 24) });
  addRo({ engine: { pn: 'SYN-ENG-40002-01', desc: 'APU engine module (synthetic)', sn: 'SYN-APU-0233' }, vendor: 5, status: 'IN_REPAIR', prio: 'CRITICAL', sent: -90, recv: -86, quoteRecv: -75, quoteAppr: -72, expected: 5, est: 900000, quoted: 840000, tat: 90, removalReason: 'Starter wear (synthetic)', removal: -94 });
  addRo({ key: 'apu', vendor: 4, status: 'IN_REPAIR', prio: 'AOG', sent: -26, recv: -22, quoteRecv: -18, quoteAppr: -16, expected: -6, est: 33000, quoted: 31000, tat: 21, removalReason: 'Output below limits (synthetic)', link: atVendor(4, 30) });
  addRo({ engine: { pn: 'SYN-ENG-40001-02', desc: 'Turbofan engine (synthetic)', sn: 'SYN-ENG-0478' }, vendor: 5, status: 'AWAITING_PARTS', prio: 'CRITICAL', sent: -120, recv: -116, quoteRecv: -105, quoteAppr: -102, expected: -12, est: 3300000, quoted: 3450000, tat: 90, removalReason: 'Shop visit (synthetic)', removal: -125 });
  addRo({ key: 'flow', vendor: 6, status: 'COMPLETED', prio: 'ROUTINE', sent: -20, recv: -16, quoteRecv: -13, quoteAppr: -12, expected: -4, completed: -2, est: 9500, quoted: 8800, final: 8800, outcome: 'REPAIRED', tat: 14, removalReason: 'Valve sticking (synthetic)', link: atVendor(6, 22) });
  // terminal alternatives
  addRo({ key: 'steer', vendor: 4, status: 'BER', prio: 'ROUTINE', sent: -55, recv: -50, quoteRecv: -44, expected: -34, closed: -40, est: 30000, quoted: 31500, tat: 21, removalReason: 'Corrosion found (synthetic)', outcome: 'BER', reason: 'Quote at or above 70% of reference value (BER suggestion accepted)', link: { ...atVendor(4, 60, 'BER'), status: 'SCRAPPED', notes: 'Beyond economical repair; mutilation reference (user-entered): SYN-MUT-0007' } });
  addRo({ key: 'flow', vendor: 6, status: 'SCRAPPED', prio: 'ROUTINE', sent: -65, recv: -61, quoteRecv: -55, quoteAppr: -53, expected: -45, closed: -48, est: 9000, quoted: 8700, tat: 14, removalReason: 'Housing crack found (synthetic)', outcome: 'SCRAPPED', reason: 'Crack beyond repair limits per vendor findings (user-entered)' });
  addRo({ key: 'dcp', vendor: 6, status: 'RETURNED_AS_IS', prio: 'ROUTINE', sent: -45, recv: -41, quoteRecv: -35, expected: -27, closed: -30, est: 6000, quoted: 5600, tat: 14, removalReason: 'Display flicker (synthetic)', outcome: 'RETURNED_AS_IS', reason: 'Quote declined; unit returned not repaired' });
  addRo({ key: 'fcv', vendor: 4, status: 'CANCELLED', prio: 'ROUTINE', sent: undefined, expected: -20, closed: -40, est: 8000, tat: 21, removalReason: 'Removal reversed (synthetic)', reason: 'Requirement withdrawn' });
  const roByStatus = (st: RepairOrder['status'], i = 0) => ros.filter((r) => r.status === st)[i]!;

  // remaining inventory (to ~30 records)
  const loc = (z: string, n: number) => `IST-${z}-${String(n).padStart(2, '0')}-${'ABC'[n % 3]}`;
  const R: ('FAA' | 'F1')[] = ['FAA', 'F1'];
  const stock: PartSpec[] = [
    { key: 'pump', status: 'IN_STOCK', serialized: true, cond: 'OH', docs: ['FAA'], loc: loc('R', 1), age: 40 },
    { key: 'fcv', status: 'IN_STOCK', serialized: true, cond: 'SV', docs: ['F1'], loc: loc('R', 2), age: 55 },
    { key: 'fdiu', status: 'IN_STOCK', serialized: true, cond: 'RP', docs: ['FAA'], loc: loc('R', 3), age: 33 },
    { key: 'dcp', status: 'IN_STOCK', serialized: true, cond: 'IT', docs: ['F1', 'WO'], loc: loc('R', 4), age: 21 },
    { key: 'flow', status: 'IN_STOCK', serialized: true, cond: 'NE', docs: ['FAA'], loc: loc('R', 5), age: 18 },
    { key: 'brake', status: 'IN_STOCK', serialized: true, cond: 'OH', docs: ['F1'], loc: loc('R', 6), age: 77 },
    { key: 'steer', status: 'IN_STOCK', serialized: true, cond: 'FN', docs: ['FAA'], loc: loc('R', 7), age: 90 },
    { key: 'oring', status: 'IN_STOCK', serialized: false, cond: 'NE', qty: 120, docs: ['COC'], loc: loc('C', 1), age: 30 },
    { key: 'gasket', status: 'IN_STOCK', serialized: false, cond: 'NE', qty: 45, docs: ['COC'], loc: loc('C', 2), age: 42 },
    { key: 'fastener', status: 'IN_STOCK', serialized: false, cond: 'NS', qty: 200, docs: ['COC'], loc: loc('C', 3), age: 63 },
    { key: 'filter', status: 'IN_STOCK', serialized: false, cond: 'NE', qty: 8, docs: ['COC'], loc: loc('C', 4), age: 12 },
    { key: 'oring', status: 'RESERVED', serialized: false, cond: 'NE', qty: 60, docs: ['COC'], loc: loc('C', 5), age: 25 },
    { key: 'gasket', status: 'RESERVED', serialized: false, cond: 'NE', qty: 20, docs: ['COC'], loc: loc('C', 6), age: 22 },
    { key: 'apu', status: 'RESERVED', serialized: true, cond: 'OH', docs: ['F1'], loc: loc('R', 8), age: 48 },
    { key: 'dcp', status: 'INSTALLED', serialized: true, cond: 'SV', docs: ['FAA'], loc: 'XX-SYN03', ac: 'XX-SYN03', age: 120 },
    { key: 'flow', status: 'INSTALLED', serialized: true, cond: 'OH', docs: ['F1'], loc: 'XX-SYN11', ac: 'XX-SYN11', age: 100 },
    { key: 'fdiu', status: 'UNSERVICEABLE', serialized: true, cond: 'US', docs: [], loc: loc('U', 1), age: 15, notes: 'Awaiting repair order decision' },
    { key: 'brake', status: 'UNSERVICEABLE', serialized: true, cond: 'AR', docs: [], loc: loc('U', 2), age: 10 },
    { key: 'oring', status: 'QUARANTINE', serialized: false, cond: 'NE', qty: 30, docs: [], loc: loc('Q', 1), age: 6, notes: 'Documents missing — awaiting conformity reference' },
    { key: 'fcv', status: 'QUARANTINE', serialized: true, cond: 'OH', docs: ['WO'], loc: loc('Q', 2), age: 9, notes: 'Documents missing — shop report only, release reference not recorded' },
    { key: 'pump', status: 'QUARANTINE', serialized: true, cond: 'RP', docs: ['FAA'], loc: loc('Q', 3), age: 4, notes: 'Held for incoming inspection (synthetic)' },
    { key: 'steer', status: 'QUARANTINE_SUSPECT', serialized: true, cond: 'OH', docs: ['F1'], loc: loc('Q', 4), age: 3, notes: 'Suspect — paperwork inconsistent, referred to Quality' },
    { key: 'gasket', status: 'SCRAPPED', serialized: false, cond: 'SCR', qty: 0, docs: [], loc: loc('S', 1), age: 70, notes: 'Scrapped; mutilation reference (user-entered): SYN-MUT-0003' },
  ];
  for (const p of stock) addPart(p);
  void R;

  // ------------------------------------------------------------ shipments
  const shipments: Shipment[] = [];
  interface ShSpec {
    id?: string;
    number?: string;
    dir: Shipment['direction'];
    mode: Shipment['mode'];
    reason: Shipment['reason'];
    carrier: string;
    origin: string;
    destination: string;
    intl: boolean;
    status: Shipment['status'];
    ship: number;
    expected: number;
    actual?: number;
    po?: string;
    ro?: string;
    incoterm?: Shipment['incoterm'];
    place?: string;
    value?: number;
    dg?: boolean;
    tracking?: string;
    holdSince?: number;
    holdReason?: string;
    note?: string;
    notes?: string;
  }
  const addSh = (s: ShSpec) => {
    const shipDate = d(s.ship);
    const n = shipments.length + 1;
    const sh: Shipment = {
      id: s.id ?? `sh_seed${pad4(n)}`,
      number: s.number ?? nextNo('SH', shipDate),
      direction: s.dir,
      mode: s.mode,
      reason: s.reason,
      carrier: s.carrier,
      origin: s.origin,
      destination: s.destination,
      isInternational: s.intl,
      status: s.status,
      customsStatus: s.intl ? 'PENDING' : 'NOT_REQUIRED',
      shipDate,
      expectedDeliveryDate: d(s.expected),
      isDangerousGoods: !!s.dg,
      createdAt: at(addDays(shipDate, -1), '10:00'),
      updatedAt: at(shipDate, '10:00'),
    };
    const seq = String(100 + n).padStart(5, '0');
    if (s.status !== 'BOOKED') sh.trackingNumber = s.tracking ?? `000-SYN${seq}`;
    if (s.po) sh.purchaseOrderId = s.po;
    if (s.ro) sh.repairOrderId = s.ro;
    if (s.incoterm) sh.incoterm = s.incoterm;
    if (s.place) sh.incotermPlace = s.place;
    if (s.value !== undefined) sh.declaredValue = s.value;
    if (s.dg) sh.dgDeclarationRef = 'SYN-DGD-00012 (user-entered)';
    if (s.notes) sh.notes = s.notes;
    if (s.intl && s.dir === 'OUTBOUND') {
      sh.exportClassification = 'ECCN 9A991 (user-entered)';
      sh.screeningRef = `SCR-26-${String(450 + n).padStart(4, '0')}`;
      sh.invoiceRef = `INV-SYN-${String(1000 + n)}`;
    }
    if (s.status !== 'BOOKED' && s.status !== 'CANCELLED') sh.shippedAt = at(shipDate, '10:00');
    if (s.status === 'AT_CUSTOMS' || s.status === 'CUSTOMS_HOLD') sh.arrivedAt = at(addDays(shipDate, 2), '12:00');
    if (s.status === 'CUSTOMS_HOLD') {
      sh.customsStatus = 'HELD';
      sh.customsHoldReason = s.holdReason ?? 'Commercial invoice value query';
      sh.customsHeldAt = at(d(s.holdSince as number), '11:00');
      sh.updatedAt = sh.customsHeldAt;
    }
    if (s.status === 'EXCEPTION') {
      sh.exceptionAt = at(addDays(shipDate, 3), '16:00');
      sh.exceptionNote = s.note ?? 'Packaging damage reported';
      sh.updatedAt = sh.exceptionAt;
    }
    if (s.status === 'DELIVERED') {
      sh.actualDeliveryDate = d(s.actual as number);
      sh.customsStatus = s.intl ? 'RELEASED' : 'NOT_REQUIRED';
      if (s.intl) sh.customsReleasedAt = at(sh.actualDeliveryDate, '08:00');
      sh.updatedAt = at(sh.actualDeliveryDate, '16:00');
    }
    if (s.status === 'CANCELLED') {
      sh.customsStatus = 'NOT_REQUIRED';
      sh.cancelledAt = at(shipDate, '12:00');
      sh.cancelReason = 'Booking withdrawn (synthetic)';
      sh.updatedAt = sh.cancelledAt;
    }
    shipments.push(sh);
    return sh;
  };

  // scenario shipments
  const scn = (id: string, number: string, s: Omit<ShSpec, 'ship' | 'expected' | 'actual'> & { ship: IsoDate; expected: IsoDate; actual: IsoDate }, extra: Partial<Shipment> = {}) => {
    const n = shipments.length + 1;
    const sh: Shipment = {
      id,
      number,
      direction: s.dir,
      mode: s.mode,
      reason: s.reason,
      carrier: s.carrier,
      trackingNumber: s.tracking,
      origin: s.origin,
      destination: s.destination,
      isInternational: s.intl,
      status: 'DELIVERED',
      customsStatus: 'RELEASED',
      shipDate: s.ship,
      expectedDeliveryDate: s.expected,
      actualDeliveryDate: s.actual,
      isDangerousGoods: false,
      shippedAt: at(s.ship, '10:00'),
      customsReleasedAt: at(s.actual, '08:00'),
      createdAt: at(addDays(s.ship, -1), '10:00'),
      updatedAt: at(s.actual, '16:00'),
      ...extra,
    };
    if (s.po) sh.purchaseOrderId = s.po;
    if (s.ro) sh.repairOrderId = s.ro;
    if (s.incoterm) sh.incoterm = s.incoterm;
    if (s.place) sh.incotermPlace = s.place;
    if (s.value !== undefined) sh.declaredValue = s.value;
    void n;
    shipments.push(sh);
  };
  scn('sh_scn0101', 'SH-26-0101', { dir: 'INBOUND', mode: 'AIR_NFO', reason: 'PURCHASE', carrier: BLUEWING, origin: 'Frankfurt (FRA)', destination: 'Istanbul (IST)', intl: true, status: 'DELIVERED', ship: '2026-03-02', expected: '2026-03-03', actual: '2026-03-03', tracking: '000-SYN00101', po: 'po_scn0318', incoterm: 'FCA', place: 'Frankfurt', value: 36900 });
  scn('sh_scn0109', 'SH-26-0109', { dir: 'OUTBOUND', mode: 'AIR_FREIGHT', reason: 'REPAIR', carrier: BLUEWING, origin: 'Istanbul (IST)', destination: 'Houston (IAH)', intl: true, status: 'DELIVERED', ship: '2026-03-05', expected: '2026-03-08', actual: '2026-03-09', tracking: '000-SYN00109', ro: 'ro_scn0127', incoterm: 'DAP', place: 'Houston', value: 12000 }, {
    exportClassification: 'ECCN 9A991 (user-entered)',
    screeningRef: 'SCR-26-0451',
    invoiceRef: 'INV-SYN-0109',
    customsHoldReason: 'Civil aircraft certification statement missing on commercial invoice',
    customsHeldAt: '2026-03-07T10:00:00.000Z',
    customsReleasedAt: '2026-03-09T08:00:00.000Z',
    notes: 'Customs hold 2026-03-07 to 2026-03-09: civil aircraft certification statement missing on commercial invoice.',
  });
  scn('sh_scn0144', 'SH-26-0144', { dir: 'INBOUND', mode: 'AIR_FREIGHT', reason: 'RETURN_AFTER_REPAIR', carrier: BLUEWING, origin: 'Houston (IAH)', destination: 'Istanbul (IST)', intl: true, status: 'DELIVERED', ship: '2026-04-02', expected: '2026-04-06', actual: '2026-04-06', tracking: '000-SYN00144', ro: 'ro_scn0127', incoterm: 'DAP', place: 'Istanbul' });

  const roRet = ros.find((r) => r.status === 'RETURNED' && r.itemType === 'ENGINE')!;
  const roSent = roByStatus('SENT_TO_VENDOR');
  const roDraft = roByStatus('DRAFT');
  const roComp = roByStatus('COMPLETED');
  const roCancel = roByStatus('CANCELLED');
  // BOOKED
  addSh({ dir: 'INBOUND', mode: 'AIR_EXPRESS', reason: 'PURCHASE', carrier: SKYLINE, origin: 'Frankfurt (FRA)', destination: 'Istanbul (IST)', intl: true, status: 'BOOKED', ship: 1, expected: 4, po: PO_ACK_SOON.id, incoterm: 'FCA', place: 'Frankfurt', value: 9200 });
  addSh({ dir: 'OUTBOUND', mode: 'ROAD', reason: 'REPAIR', carrier: SKYLINE, origin: 'Istanbul (IST)', destination: 'Izmir (ADB)', intl: false, status: 'BOOKED', ship: 2, expected: 3, ro: roDraft.id });
  // IN_TRANSIT (1 overdue)
  addSh({ dir: 'INBOUND', mode: 'AIR_EXPRESS', reason: 'PURCHASE', carrier: BLUEWING, origin: 'Paris (CDG)', destination: 'Istanbul (IST)', intl: true, status: 'IN_TRANSIT', ship: -2, expected: 1, po: PO_SHIP_AOG.id, incoterm: 'FCA', place: 'Toulouse', value: 41200 });
  addSh({ dir: 'OUTBOUND', mode: 'AIR_FREIGHT', reason: 'REPAIR', carrier: BLUEWING, origin: 'Istanbul (IST)', destination: 'Houston (IAH)', intl: true, status: 'IN_TRANSIT', ship: -7, expected: -2, ro: roSent.id, incoterm: 'DAP', place: 'Houston', value: 15000 });
  addSh({ dir: 'INBOUND', mode: 'ROAD', reason: 'RETURN_AFTER_REPAIR', carrier: SKYLINE, origin: 'Izmir (ADB)', destination: 'Istanbul (IST)', intl: false, status: 'IN_TRANSIT', ship: -1, expected: 2, ro: roComp.id });
  // AT_CUSTOMS
  addSh({ dir: 'INBOUND', mode: 'AIR_FREIGHT', reason: 'LOAN', carrier: BLUEWING, origin: 'Singapore (SIN)', destination: 'Istanbul (IST)', intl: true, status: 'AT_CUSTOMS', ship: -4, expected: 1, incoterm: 'DAP', place: 'Istanbul', value: 5600 });
  // CUSTOMS_HOLD: >3 days (critical) and <3 days (warning)
  addSh({ dir: 'INBOUND', mode: 'AIR_FREIGHT', reason: 'PURCHASE', carrier: SKYLINE, origin: 'Frankfurt (FRA)', destination: 'Istanbul (IST)', intl: true, status: 'CUSTOMS_HOLD', ship: -10, expected: 4, po: PO_SHIP_LATE.id, incoterm: 'FCA', place: 'Frankfurt', value: 17800, holdSince: -6 });
  addSh({ dir: 'OUTBOUND', mode: 'AIR_EXPRESS', reason: 'LOAN', carrier: BLUEWING, origin: 'Istanbul (IST)', destination: 'Amsterdam (AMS)', intl: true, status: 'CUSTOMS_HOLD', ship: -4, expected: 3, incoterm: 'DAP', place: 'Amsterdam', value: 3300, holdSince: -2, holdReason: 'Documentation query on commercial invoice' });
  // EXCEPTION (overdue, critical)
  addSh({ dir: 'INBOUND', mode: 'AIR_FREIGHT', reason: 'PURCHASE', carrier: SKYLINE, origin: 'Miami (MIA)', destination: 'Istanbul (IST)', intl: true, status: 'EXCEPTION', ship: -12, expected: -3, po: PO_SHIP_OVERDUE.id, incoterm: 'FCA', place: 'Miami', value: 14800 });
  // DELIVERED: engine ROAD DG outbound, late inbound return, late PO inbound
  addSh({ dir: 'OUTBOUND', mode: 'ROAD', reason: 'REPAIR', carrier: SKYLINE, origin: 'Istanbul (IST)', destination: 'Derby (EMA)', intl: true, status: 'DELIVERED', ship: -175, expected: -168, actual: -167, ro: roRet.id, incoterm: 'DAP', place: 'Derby', value: 2800000, dg: true });
  addSh({ dir: 'INBOUND', mode: 'ROAD', reason: 'RETURN_AFTER_REPAIR', carrier: SKYLINE, origin: 'Derby (EMA)', destination: 'Istanbul (IST)', intl: true, status: 'DELIVERED', ship: -66, expected: -63, actual: -62, ro: roRet.id, incoterm: 'DAP', place: 'Istanbul', dg: true });
  addSh({ dir: 'INBOUND', mode: 'AIR_FREIGHT', reason: 'PURCHASE', carrier: BLUEWING, origin: 'Miami (MIA)', destination: 'Istanbul (IST)', intl: true, status: 'DELIVERED', ship: -20, expected: -16, actual: -14, po: PO_RECV_LATE.id, incoterm: 'FCA', place: 'Miami', value: 37000 });
  // CANCELLED
  addSh({ dir: 'OUTBOUND', mode: 'AIR_EXPRESS', reason: 'REPAIR', carrier: BLUEWING, origin: 'Istanbul (IST)', destination: 'Houston (IAH)', intl: true, status: 'CANCELLED', ship: -38, expected: -34, ro: roCancel.id, incoterm: 'DAP', place: 'Houston' });
  void PO_ACK_AOG;

  // ------------------------------------------------------------ schema v2 additions (no PRNG use: earlier values unchanged)
  // Shipments: declared values are USD; origin/destination countries come from the airport codes (holiday inputs, advisory).
  const AIRPORT_COUNTRY: Record<string, string> = { FRA: 'DE', IST: 'TR', IAH: 'US', CDG: 'FR', ADB: 'TR', SIN: 'SG', AMS: 'NL', MIA: 'US', EMA: 'GB' };
  const countryOfPlace = (place: string): string | undefined => AIRPORT_COUNTRY[/\(([A-Z]{3})\)/.exec(place)?.[1] ?? ''];
  for (const sh of shipments) {
    if (sh.declaredValue !== undefined) sh.declaredValueCurrency = 'USD';
    const oc = countryOfPlace(sh.origin);
    const dc = countryOfPlace(sh.destination);
    if (oc) sh.originCountry = oc;
    if (dc) sh.destinationCountry = dc;
  }
  // One foreign-currency PO (EUR) and one foreign-currency RO (GBP) with MANUAL snapshots: no invented rate is labelled as ECB.
  const SEED_FX_REASON = 'Synthetic seed rate (demo data)';
  const manualSnapshot = (currency: 'EUR' | 'GBP', amount: number, rate: number, when: IsoDateTime): FxSnapshot => ({
    baseCurrency: 'USD',
    quoteCurrency: currency,
    amountOriginal: amount,
    amountBase: round2(amount * rate),
    fxRate: rate,
    fxRateDate: when.slice(0, 10),
    fxSource: 'MANUAL',
    fxRetrievedAt: when,
    manualReason: SEED_FX_REASON,
  });
  {
    const orderDate = d(-70);
    const submittedAt = at(addDays(orderDate, 1), '09:00');
    const lines: PurchaseOrderLine[] = [{ id: `pol_seed${pad4(++lineSeq)}`, partNumber: CAT.gasket.pn, description: CAT.gasket.desc, quantity: 40, unitPrice: 110, condition: 'NE' }];
    const eurPo: PurchaseOrder = {
      id: 'po_seedfx01',
      number: 'PO-26-0301',
      supplierId: S(1),
      status: 'CLOSED',
      priority: 'ROUTINE',
      orderDate,
      promisedDeliveryDate: d(-55),
      originalPromisedDate: d(-55),
      actualDeliveryDate: d(-56),
      currency: 'EUR',
      lines,
      shippingCost: 180,
      notes: 'Synthetic EUR order with a manual rate snapshot (demo data).',
      submittedAt,
      acknowledgedAt: at(addDays(orderDate, 2), '11:00'),
      shippedAt: at(addDays(orderDate, 4), '10:00'),
      receivedAt: at(d(-56), '14:00'),
      closedAt: at(d(-53), '15:00'),
      fx: manualSnapshot('EUR', 4580, 1.08, submittedAt),
      createdAt: at(orderDate, '08:00'),
      updatedAt: at(d(-53), '15:00'),
    };
    pos.push(eurPo);
    const approvedAt = at(d(-22), '09:00');
    const gbpRo: RepairOrder = {
      id: 'ro_seedfx01',
      number: 'RO-26-0101',
      itemType: 'COMPONENT',
      partNumber: CAT.brake.pn,
      serialNumber: 'SYN-BRK-4417',
      description: CAT.brake.desc,
      vendorId: S(5),
      status: 'IN_REPAIR',
      priority: 'ROUTINE',
      workscope: 'Repair/overhaul as required per CMM',
      removalReason: 'Removed for scheduled shop visit (synthetic)',
      removalDate: d(-35),
      sentDate: d(-32),
      vendorReceivedDate: d(-28),
      quoteReceivedDate: d(-24),
      quoteApprovedDate: d(-22),
      expectedCompletionDate: d(12),
      contractedTatDays: 45,
      currency: 'GBP',
      estimatedCost: 8000,
      quotedCost: 7400,
      quotedFx: manualSnapshot('GBP', 7400, 1.27, approvedAt),
      notes: 'Synthetic GBP repair with a manual rate snapshot (demo data).',
      createdAt: at(d(-35), '08:00'),
      updatedAt: at(d(-20), '15:00'),
    };
    ros.push(gbpRo);
  }

  // ------------------------------------------------------------ activity
  const activity: ActivityLogEntry[] = [];
  let actSeq = 0;
  const log = (entity: EntityType, entityId: string, entityLabel: string, action: ActivityLogEntry['action'], when: IsoDateTime, summary: string, from?: string, to?: string) => {
    activity.push({ id: `act_seed${pad4(++actSeq)}`, at: when, actor: DEMO_ACTOR, entity, entityId, entityLabel, action, ...(from ? { fromStatus: from } : {}), ...(to ? { toStatus: to } : {}), summary });
  };
  for (const s of suppliers) log('SUPPLIER', s.id, s.number, 'CREATE', s.createdAt, `Created supplier ${s.name}`);
  for (const p of pos) {
    log('PURCHASE_ORDER', p.id, p.number, 'CREATE', p.createdAt, `Created purchase order ${p.number}`);
    if (p.status !== 'DRAFT') log('PURCHASE_ORDER', p.id, p.number, 'STATUS_CHANGE', p.updatedAt, `Status ${PO_STATUS_LABELS.DRAFT} → ${PO_STATUS_LABELS[p.status]}`, 'DRAFT', p.status);
  }
  for (const p of parts) log('SPARE_PART', p.id, `${p.partNumber} ${p.serialNumber ?? p.batchNumber ?? ''}`.trim(), 'CREATE', p.createdAt, `Created spare part record ${p.partNumber}`);
  for (const r of ros) {
    log('REPAIR_ORDER', r.id, r.number, 'CREATE', r.createdAt, `Created repair order ${r.number}`);
    if (r.status !== 'DRAFT' && r.id !== 'ro_scn0127') log('REPAIR_ORDER', r.id, r.number, 'STATUS_CHANGE', r.updatedAt, `Status ${RO_STATUS_LABELS.DRAFT} → ${RO_STATUS_LABELS[r.status]}`, 'DRAFT', r.status);
  }
  // docs/11 scenario trail
  const scnTrail: [string, string, string, string][] = [
    ['2026-03-05T09:00:00.000Z', 'DRAFT', 'SENT_TO_VENDOR', 'Status Draft → Sent to vendor'],
    ['2026-03-09T15:00:00.000Z', 'SENT_TO_VENDOR', 'RECEIVED_BY_VENDOR', 'Status Sent to vendor → Received by vendor'],
    ['2026-03-13T16:00:00.000Z', 'RECEIVED_BY_VENDOR', 'UNDER_EVALUATION', 'Status Received by vendor → Under evaluation (quote recorded)'],
    ['2026-03-18T09:00:12.000Z', 'UNDER_EVALUATION', 'QUOTE_APPROVED', 'Status Under evaluation → Quote approved (quote 14,700 within estimate 16,000)'],
    ['2026-03-19T09:00:00.000Z', 'QUOTE_APPROVED', 'IN_REPAIR', 'Status Quote approved → In repair'],
    ['2026-04-01T15:04:51.000Z', 'IN_REPAIR', 'COMPLETED', 'Status In repair → Repair completed (vendor-reported)'],
    ['2026-04-07T09:10:03.000Z', 'COMPLETED', 'RETURNED', 'Status Repair completed (vendor-reported) → Received back from vendor'],
  ];
  for (const [when, f, t, sum] of scnTrail) log('REPAIR_ORDER', 'ro_scn0127', 'RO-26-0127', 'STATUS_CHANGE', when, sum, f, t);
  for (const s of shipments) {
    log('SHIPMENT', s.id, s.number, 'CREATE', s.createdAt, `Created shipment ${s.number}`);
    if (s.status !== 'BOOKED') log('SHIPMENT', s.id, s.number, 'STATUS_CHANGE', s.updatedAt, `Status ${SHIPMENT_STATUS_LABELS.BOOKED} → ${SHIPMENT_STATUS_LABELS[s.status]}`, 'BOOKED', s.status);
  }
  activity.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));

  return {
    schemaVersion: SCHEMA_VERSION,
    seededAt: nowIso ?? at(today, '08:00'),
    settings: { homeCountry: 'TR' },
    suppliers,
    purchaseOrders: pos,
    spareParts: parts,
    repairOrders: ros,
    shipments,
    activity,
  };
}
