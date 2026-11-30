import type { Priority } from './types';

/** Upcoming window for alerts and "due soon" flags (ADR-0004 D4). */
export const DUE_SOON_DAYS = 7;
/** RO quote waiting for a decision for this many days or more raises V1-AL-09 (docs/10, 48 h). */
export const QUOTE_PENDING_DAYS = 2;
/** Customs hold older than this many days is critical (V1-AL-08, configurable constant). */
export const CUSTOMS_HOLD_CRITICAL_DAYS = 3;
/** RO more than this many days late is critical (V1-AL-03). */
export const RO_CRITICAL_DAYS_LATE = 7;
/** BER suggestion threshold (suggestion only, never automatic). */
export const BER_THRESHOLD_PERCENT = 70;
/** On-time tolerance in whole days by PO priority; OTD compares actual to originalPromisedDate (D5 + review). */
export const OTD_TOLERANCE_DAYS: Record<Priority, number> = { AOG: 0, CRITICAL: 0, ROUTINE: 2 };
/** Minimum completed orders (RECEIVED/CLOSED POs + RETURNED ROs) before a supplier score is shown. */
export const MIN_COMPLETED_ORDERS_FOR_SCORE = 3;
export const REQUIRED_CHECKLIST_ITEMS = 4;
