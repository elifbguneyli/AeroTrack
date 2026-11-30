---
name: logistics-customs-compliance
description: "AeroTrack shipment lifecycle, milestones, customs status, Incoterms, international compliance checklist (export classification, screening reference, DG declaration) and its blocking rule. Use when specifying, building or testing shipment and customs features."
---
# Logistics & customs compliance (from docs/04; record-and-checklist only)

## Shipment
Direction (INBOUND/OUTBOUND), mode (COURIER, AIRLINE_NFO, OBC, AIR_FREIGHT, ROAD, SEA, COMAT), carrier, tracking/AWB,
Incoterm + named place, reason (PURCHASE, REPAIR, RETURN_AFTER_REPAIR, EXCHANGE_CORE, WARRANTY, LOAN), linked order
lines/units, declared value + currency, HS codes (user-entered), country of origin.

## Milestones (timestamps)
BOOKED, PICKED_UP, DEPARTED, ARRIVED, CUSTOMS_HELD (reason), CUSTOMS_RELEASED, DELIVERED, EXCEPTION (damage/misroute).
Customs status: NOT_REQUIRED, PENDING, HELD, RELEASED.

## International compliance checklist (BR-05) — must be complete before SHIPPED
- [ ] Export classification recorded (e.g., "ECCN 9A991 (user-entered)")
- [ ] Restricted-party screening reference recorded
- [ ] DG declaration reference if any line is hazmat
- [ ] Commercial / pro-forma invoice attached (reason for movement stated)
Quality override allowed with reason; audited.

## Wording
Never "cleared for export", "duty-free approved" or "DG compliant" as system output. Use "Checklist complete" and
"Recorded by <user>". Every customs/DG/export field shows the hint `[NEEDS PROFESSIONAL VERIFICATION]`.
