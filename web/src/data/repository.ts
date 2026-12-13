import type { DeleteGuard } from '../domain/rules';
import type { TransitionEntityType, TransitionPayload } from '../domain/workflows';
import type {
  Alert,
  BaseRecord,
  CollectionName,
  CurrencyCode,
  DbState,
  EntityOf,
  IsoDate,
  PurchaseOrder,
  PurchaseOrderLine,
  RepairOrder,
  PartDocument,
  Shipment,
  SparePart,
  Supplier,
} from '../domain/types';
import type { StoreNotice } from './persistence';

type Base = keyof BaseRecord;
/** Fields owned by workflow actions: ignored on create, rejected on update. */
export type PoOwned = 'status' | 'fx' | 'originalPromisedDate' | 'actualDeliveryDate' | 'submittedAt' | 'acknowledgedAt' | 'shippedAt' | 'receivedAt' | 'closedAt' | 'cancelledAt' | 'cancelReason';
export type RoOwned = 'status' | 'quotedFx' | 'finalFx' | 'sentDate' | 'vendorReceivedDate' | 'quoteReceivedDate' | 'quoteApprovedDate' | 'completedDate' | 'returnedDate' | 'closedDate' | 'closeReason' | 'quotedCost' | 'finalCost' | 'outcome';
export type ShipmentOwned = 'status' | 'customsStatus' | 'customsHoldReason' | 'actualDeliveryDate' | 'shippedAt' | 'arrivedAt' | 'customsHeldAt' | 'customsReleasedAt' | 'exceptionAt' | 'exceptionNote' | 'cancelledAt' | 'cancelReason';

export type SupplierInput = Omit<Supplier, Base | 'number'>;
export type PurchaseOrderInput = Omit<PurchaseOrder, Base | 'number' | PoOwned | 'lines' | 'currency'> & {
  lines: (Omit<PurchaseOrderLine, 'id'> & { id?: string })[];
  /** Defaults to USD. Editable in DRAFT only. */
  currency?: CurrencyCode;
};
export type SparePartInput = Omit<SparePart, Base | 'documents'> & { documents: (Omit<PartDocument, 'id'> & { id?: string })[] };
/** `currency` defaults to USD and is fixed once a quote is recorded; `estimatedCost` is in that currency. */
export type RepairOrderInput = Omit<RepairOrder, Base | 'number' | RoOwned | 'currency'> & { currency?: CurrencyCode };
export type ShipmentInput = Omit<Shipment, Base | 'number' | ShipmentOwned>;

export interface InputTypes {
  suppliers: SupplierInput;
  purchaseOrders: PurchaseOrderInput;
  spareParts: SparePartInput;
  repairOrders: RepairOrderInput;
  shipments: ShipmentInput;
}
export type InputOf<K extends CollectionName> = InputTypes[K];

export interface Repository<K extends CollectionName> {
  /** Synchronous read from the in-memory snapshot (same array reference until the collection changes). */
  list(): readonly EntityOf<K>[];
  get(id: string): EntityOf<K> | undefined;
  /** Validates, stamps id / business number / timestamps, logs activity, persists. Rejects with ValidationError. */
  create(input: InputOf<K>): Promise<EntityOf<K>>;
  /** Merges `patch` (undefined clears an optional field). Rejects with ValidationError / NotFoundError. */
  update(id: string, patch: Partial<InputOf<K>>): Promise<EntityOf<K>>;
  /** Hard delete (ADR-0004 D2). Rejects with BlockedError when a guard blocks it. */
  remove(id: string): Promise<void>;
  /** Pre-check for UI: can this record be deleted, and why not. */
  canRemove(id: string): DeleteGuard;
}

export interface TransitionOutcome<K extends CollectionName> {
  entity: EntityOf<K>;
  warnings: string[];
}

export interface Store {
  readonly suppliers: Repository<'suppliers'>;
  readonly purchaseOrders: Repository<'purchaseOrders'>;
  readonly spareParts: Repository<'spareParts'>;
  readonly repairOrders: Repository<'repairOrders'>;
  readonly shipments: Repository<'shipments'>;
  /** Immutable snapshot; a new reference after every change (useSyncExternalStore). */
  getSnapshot(): DbState;
  subscribe(listener: () => void): () => void;
  /** Current notice (corruption reset, dropped records, storage unavailable) or null; stable reference. */
  getNotice(): StoreNotice | null;
  dismissNotice(): void;
  /** Local calendar date used for derived values. */
  today(): IsoDate;
  /** Derived alerts for the current snapshot (memoised per snapshot + date). */
  getAlerts(): Alert[];
  /** Run a workflow event. Rejects with TransitionError / NotFoundError. */
  transition(kind: 'PURCHASE_ORDER', id: string, event: string, payload?: TransitionPayload): Promise<TransitionOutcome<'purchaseOrders'>>;
  transition(kind: 'REPAIR_ORDER', id: string, event: string, payload?: TransitionPayload): Promise<TransitionOutcome<'repairOrders'>>;
  transition(kind: 'SHIPMENT', id: string, event: string, payload?: TransitionPayload): Promise<TransitionOutcome<'shipments'>>;
  transition(kind: TransitionEntityType, id: string, event: string, payload?: TransitionPayload): Promise<TransitionOutcome<CollectionName>>;
  /** Replace all data with a fresh seed (activity log included). Theme preference is untouched. */
  resetDemoData(): Promise<void>;
  /** Pretty-printed JSON of the full state. Export only: there is no import in v1 (SEC-11). */
  exportJson(): string;
  /** Detach the multi-tab `storage` listener (tests / unmount). */
  dispose(): void;
}
