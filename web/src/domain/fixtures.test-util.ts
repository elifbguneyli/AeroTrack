import type { PurchaseOrder, RepairOrder, Shipment, SparePart, Supplier } from './types';

export const TODAY = '2026-11-30';
export const NOW = '2026-11-30T12:00:00.000Z';
const base = { id: 'x_1', createdAt: NOW, updatedAt: NOW };

export const supplier = (over: Partial<Supplier> = {}): Supplier => ({
  ...base,
  id: 'sup_1',
  number: 'SUP-0001',
  name: 'Test Supplier (fictional)',
  type: 'DISTRIBUTOR',
  approvalStatus: 'APPROVED',
  country: 'DE',
  contactName: 'Lena Vogt',
  contactEmail: 'lena.v@example.com',
  ...over,
});
export const po = (over: Partial<PurchaseOrder> = {}): PurchaseOrder => ({
  ...base,
  id: 'po_1',
  number: 'PO-26-0001',
  supplierId: 'sup_1',
  status: 'DRAFT',
  priority: 'ROUTINE',
  orderDate: '2026-11-20',
  promisedDeliveryDate: '2026-12-10',
  currency: 'USD',
  lines: [{ id: 'pol_1', partNumber: 'SYN-HP-30421-03', description: 'Hydraulic pump', quantity: 2, unitPrice: 100.5, condition: 'OH' }],
  shippingCost: 50,
  ...over,
});
export const ro = (over: Partial<RepairOrder> = {}): RepairOrder => ({
  ...base,
  id: 'ro_1',
  number: 'RO-26-0001',
  itemType: 'COMPONENT',
  partNumber: 'SYN-HP-30421-03',
  serialNumber: 'SYN-HP-1187',
  description: 'Hydraulic pump',
  vendorId: 'sup_4',
  status: 'DRAFT',
  priority: 'ROUTINE',
  workscope: 'Repair/overhaul as required per CMM',
  expectedCompletionDate: '2026-12-20',
  currency: 'USD',
  estimatedCost: 10000,
  ...over,
});
export const shipment = (over: Partial<Shipment> = {}): Shipment => ({
  ...base,
  id: 'sh_1',
  number: 'SH-26-0001',
  direction: 'INBOUND',
  mode: 'AIR_FREIGHT',
  reason: 'PURCHASE',
  carrier: 'Bluewing Air Logistics BV (fictional)',
  trackingNumber: '000-SYN00501',
  origin: 'Frankfurt (FRA)',
  destination: 'Istanbul (IST)',
  isInternational: true,
  status: 'BOOKED',
  customsStatus: 'PENDING',
  shipDate: '2026-11-28',
  expectedDeliveryDate: '2026-12-02',
  isDangerousGoods: false,
  ...over,
});
export const part = (over: Partial<SparePart> = {}): SparePart => ({
  ...base,
  id: 'sp_1',
  partNumber: 'SYN-HP-30421-03',
  isSerialized: true,
  serialNumber: 'SYN-HP-1187',
  description: 'Hydraulic pump',
  quantity: 1,
  unitOfMeasure: 'EA',
  condition: 'OH',
  location: 'IST-R-04-B',
  status: 'IN_STOCK',
  documents: [{ id: 'doc_1', type: 'FAA_8130_3', reference: 'SYN-8130-55190' }],
  unitCost: 1000,
  ...over,
});
