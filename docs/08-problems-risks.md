# 08 — Business Problems, Manual-Process Inefficiencies, Bottlenecks and Operational Risks

> Evidence tags are defined in [README.md](README.md). Many items below are `[INDUSTRY PRACTICE]` observations
> common across aviation materials departments; quantified impacts are `[REPORTED]` or `[ASSUMPTION]`.

## 1. Typical "as-is" process (spreadsheets + email)

- Requirements arrive by phone, email, or chat from line maintenance.
- Buyers keep RFQ status in personal spreadsheets; quotes live in email attachments (PDF).
- PO created in ERP/accounting tool (or Word template) without linking quote or certificate requirements.
- Repair orders tracked in a shared Excel "RO log" with manual status columns.
- Certificates (8130-3 / Form 1) scanned to shared drives with inconsistent file names.
- Shipment tracking via carrier websites; customs status via email with brokers.
- KPI reports compiled manually monthly — often late and contested.

## 2. Problems and their root causes

| # | Problem | Root cause | Impact |
|---|---|---|---|
| P1 | **No single source of truth** for order/repair status | Data split across email, spreadsheets, ERP | Time lost answering "where is my part?" `[INDUSTRY PRACTICE]` |
| P2 | **Lost or mismatched certificates** | Manual filing; P/N/S/N typos | Parts quarantined, re-requested; AOG prolonged; audit findings `[INDUSTRY PRACTICE]` |
| P3 | **Slow RFQ cycles** | Sequential emailing, no comparison template | Higher cost, missed availability `[INDUSTRY PRACTICE]` |
| P4 | **Repair TAT overruns not visible** | No timestamps; contract TATs not recorded | Extra exchanges/leases, AOGs `[INDUSTRY PRACTICE]` |
| P5 | **Quote approvals waiting** | Repair quotes sit in an inbox | Inflated TAT blamed on shop `[INDUSTRY PRACTICE]` |
| P6 | **Unserviceable units forgotten** ("unserviceable backlog") | Removed units not promptly put on RO | Capital tied up, rotable pool shortage `[INDUSTRY PRACTICE]` |
| P7 | **Late core returns** | No core due-date tracking | Penalties, outright-sale charges `[INDUSTRY PRACTICE]` |
| P8 | **Duplicate / unapproved supplier use** | No enforced ASL | Quality and SUP risk `[VERIFIED — risk described in AC 21-29D]` |
| P9 | **Customs delays & errors** | Inconsistent descriptions, HS codes, values; missing repair-and-return docs | Holds, duties paid unnecessarily `[INDUSTRY PRACTICE]` |
| P10 | **Invoice disputes** | Invoice vs approved quote not compared; O&A unapproved | Overpayment, supplier friction `[INDUSTRY PRACTICE]` |
| P11 | **Warranty not claimed** | No link between previous repair and new removal | Paying twice for same failure `[INDUSTRY PRACTICE]` |
| P12 | **Key-person dependency** | Knowledge in individual inboxes | Continuity risk `[INDUSTRY PRACTICE]` |
| P13 | **KPI disputes** | No agreed definitions; manual data | Supplier reviews ineffective `[INDUSTRY PRACTICE]` |
| P14 | **Shelf-life expiry** | No expiry tracking | Write-offs; risk of issuing expired material `[INDUSTRY PRACTICE]` |
| P15 | **Currency & landed cost blind spots** | Quotes in different currencies & Incoterms | Wrong award decisions `[INDUSTRY PRACTICE]` |

## 3. Bottlenecks in the end-to-end flow

```
Removal ─(P6 backlog)─► RO creation ─(P3 vendor selection)─► Shipping ─(P9 customs)─► Shop T&E
   ─(P5 quote approval)─► Repair ─(piece-part shortages, REPORTED)─► Release ─(P2 docs)─► Return shipping
   ─(P9)─► Receiving inspection ─(P2 doc mismatch)─► Stock
```

The **largest external bottleneck in the current market is parts availability inside repair shops** (especially
engines). `[REPORTED — IATA, Aviation Week]` AeroTrack cannot fix that, but it can make it visible (e.g., "awaiting
parts" sub-status on ROs) and reduce internal delays that are controllable (P5, P6, P9, P2).

## 4. Operational risk register

| ID | Risk | Likelihood / Impact `[ASSUMPTION]` | Mitigation in AeroTrack (prototype) |
|---|---|---|---|
| R1 | **Unapproved / counterfeit part enters stock** (cf. AOG Technics falsified certificates, 2023) | Low / Severe | ASL enforcement; required-doc checklist; "verify certificate with issuer" task; Quarantine–Suspect status; link to FAA SUP guidance `[VERIFIED — EASA SUP notice; AC 21-29D]` |
| R2 | Certificate P/N/S/N mismatch undetected | Medium / High | Metadata match check blocking move to serviceable stock |
| R3 | Expired shelf-life item issued | Medium / High | Expiry block on issue |
| R4 | Export to restricted party/destination | Low / Severe | Mandatory screening reference field on international shipments; block if absent |
| R5 | DG shipped undeclared | Low / Severe | Hazmat flag on part; DG declaration ref required |
| R6 | AOG prolonged by internal approval delays | Medium / High | AOG fast path; escalation timers |
| R7 | Supplier insolvency / capacity loss | Medium / Medium | Multi-source visibility; concentration report |
| R8 | Data entry errors (P/N typos) | High / Medium | P/N master-data validation; normalisation (strip spaces/dashes for search) |
| R9 | Unauthorised changes / fraud | Low / High | Role-based access, approval thresholds, immutable audit log, segregation of duties (requester ≠ approver) |
| R10 | Over-reliance on prototype for real decisions | Medium / Severe | Disclaimers; synthetic-data-only policy; neutral wording (see 06 §5) |
| R11 | Currency fluctuation | Medium / Low | Store original currency + FX rate snapshot |
| R12 | Loss of documents | Medium / High | Central document store with versioning & backups |

## 5. Value hypotheses for AeroTrack `[ASSUMPTION]`

| Hypothesis | Measurable outcome |
|---|---|
| Central RO tracking with timestamps reduces "status chasing" | Fewer status emails; WIP aging visible daily |
| Quote approval alerts reduce customer-side delay | Quote approval time ↓ |
| Unserviceable-backlog view accelerates induction | Internal handling time ↓ |
| Doc-match checks reduce receiving rejections | Documentation error rate ↓ |
| Core-due alerts reduce penalties | Late cores ↓ |
| Standard KPI definitions improve supplier reviews | Scorecards produced automatically |

## Sources

- FAA AC 21-29D — https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentID/1029789
- EASA SUP notice, AOG Technics — https://www.easa.europa.eu/en/domains/aircraft-products/suspected-unapproved-parts/aircraft-parts-distributed-aog-technics
- IATA single-aisle engine MRO paper — https://www.iata.org/contentassets/85b59d951fc04c1c83fa2aab47824300/single-aisle-aircraft-engines-mro.pdf
- Aviation Week 2025 MRO Market Summary — https://aviationweek.com/sites/default/files/2024-11/2025%20Commercial%20Fleet%20and%20MRO%20Market%20Summary%20Report.pdf
- Trade press on IATA supply-chain cost — https://avm-mag.com/aerospace-supply-chain-bottlenecks-continue-to-constrain-airlines
