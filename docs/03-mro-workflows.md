# 03 — Maintenance, Repair and Overhaul (MRO) Workflows

> Focus: **off-wing component and engine repair** as seen by the party that owns the part (airline, lessor,
> distributor) and by the repair shop. Evidence tags are defined in [README.md](README.md).

## 1. MRO segments

| Segment | What it covers | Relevance to AeroTrack |
|---|---|---|
| Line maintenance | Daily checks, defect rectification, part swaps at the gate | Source of unscheduled removals & AOG demand |
| Base / heavy maintenance | A/C checks in hangar | Large piece-part demand, kitted materials |
| **Component MRO** | Repair/overhaul of rotables (pumps, valves, avionics, actuators, wheels/brakes) | Core repair-order tracking |
| **Engine MRO** | Engine shop visits, module repair, LLP replacement | High-value, long-TAT tracking |
| Landing gear / APU | Specialist overhaul | Same pattern as engines, simpler |

Industry scale `[REPORTED — Aviation Week 2025 MRO Market Summary]`: engine maintenance was forecast at about
**USD 59.5 bn** of 2025 commercial MRO demand, components about **USD 25.9 bn**, line about **USD 21.1 bn**.

## 2. Component repair lifecycle (owner's perspective)

```
INSTALLED ─► REMOVED (unscheduled/scheduled) ─► UNSERVICEABLE TAG + reason for removal
     ▲                                                     │
     │                                                     ▼
 ISSUED ◄─ SERVICEABLE STOCK ◄─ RECEIVED + INSPECTED ◄─ REPAIR ORDER created → SHIPPED TO SHOP
                                     ▲                                             │
                                     │                                             ▼
                               SHIPPED BACK ◄─ RELEASED (8130-3/Form 1) ◄─ REPAIR IN WORK ◄─ QUOTE APPROVED ◄─ TEARDOWN/EVALUATION ◄─ RECEIVED AT SHOP
                                                                                                    │
                                                                                                    └─► BER / NO-FAULT-FOUND / RETURN AS-IS / SCRAP
```

### Detailed steps

| # | Step | Owner | Key data / documents |
|---|---|---|---|
| 1 | Removal | Line/base mx | Aircraft reg, position, date, TSN/CSN, **reason for removal**, unserviceable tag `[INDUSTRY PRACTICE]` |
| 2 | Repair decision | Materials/repair planner | Repair vs exchange vs scrap; which shop (approved vendor with capability for that P/N) |
| 3 | Repair Order (RO) | Repair buyer | P/N, S/N, workscope requested, NTE amount, required release (e.g., 8130-3 + EASA dual), TAT target, warranty claim? |
| 4 | Ship to shop | Logistics | Packing, export docs (see 04), tracking |
| 5 | Receipt at shop | Repair station | Receiving inspection, induction date (**TAT clock start** — see 07) |
| 6 | Teardown & evaluation (T&E) | Repair station | Findings report, parts needing replacement |
| 7 | **Quote** | Repair station → owner | Labour, materials, O&A, BER recommendation, quoted TAT |
| 8 | Quote approval / rejection | Owner | Approve within NTE automatically? Approve/reject/return as-is |
| 9 | Repair / overhaul | Repair station | Work per CMM/approved data; SB embodiment; piece-part procurement (can stall here) |
| 10 | Test & release | Repair station | Functional test, **release certificate** (8130-3 / Form 1), shop findings, work order `[VERIFIED — form use per Order 8130.21; records per 14 CFR 43.9]` |
| 11 | Ship back | Repair station / logistics | Commercial invoice, AWB |
| 12 | Receiving inspection | Owner | Docs vs unit check; to serviceable stock |
| 13 | Invoice & close | Finance | Invoice vs approved quote; warranty credits |

### Workscope terms (as certified on release documents)
`Inspected/Tested`, `Repaired`, `Overhauled`, `Modified`, (and `New` for production). These appear in the
status/work block of 8130-3/Form 1. `[VERIFIED — FAA Order 8130.21; EASA Form 1 instructions]`
Exact definitions (e.g., what "overhauled" means) come from 14 CFR 43.2 and the manufacturer's maintenance
manuals. `[NEEDS PROFESSIONAL VERIFICATION]`

### Common repair outcomes
| Outcome | Meaning |
|---|---|
| Repaired / Overhauled | Normal return to service |
| **NFF (No Fault Found)** | Shop could not reproduce the fault; often still test-fee charged `[INDUSTRY PRACTICE]` |
| **BER** | Repair cost exceeds an economic threshold (often expressed as % of new or exchange price; e.g., 60–75%) `[INDUSTRY PRACTICE]` `[ASSUMPTION: default 70% configurable]` |
| Return as-is (RAI) / Not repaired | Owner declines quote |
| Scrap | Unit mutilated / disposed |
| Warranty | Repair under OEM/shop warranty; no or reduced charge |

## 3. Pricing models for repairs `[INDUSTRY PRACTICE]`

- **Time & materials (T&M)** — labour hours × rate + parts.
- **Flat rate / fixed price** — fixed price per workscope; plus **over-and-above (O&A)** for unusual damage.
- **Not-to-exceed (NTE)** — owner authorises up to a cap without re-approval.
- **Cap / ceiling price** — contracted maximum.
- **PBH / pool** — per flight hour, repair cost not per event.

## 4. Engine shop visit workflow

| Phase | Activities | Data to track |
|---|---|---|
| Planning | Removal forecast based on EGT margin, LLP life, ADs, hardware condition; slot booking at shop | Planned removal date, shop slot, lease engine need `[INDUSTRY PRACTICE]` |
| Removal & transport | Engine removed, preserved, shipped on stand (often by road/sea or freighter) | Engine S/N, ESN records package, stand S/N, shipping docs; DG classification (see 04) |
| Induction | Incoming inspection, records review | Induction date |
| Workscope definition | Module-level workscope (fan, core/HPC/HPT, LPT, gearbox); LLP replacement plan | Workscope doc, LLP sheet |
| Disassembly & inspection | Module teardown, NDT | Findings |
| Parts & repairs | New parts, used serviceable material (USM), PMA, DER repairs (US) | Parts availability is now the dominant TAT driver `[REPORTED]` |
| Assembly & test | Reassembly, test-cell run | Test results |
| Release | Release certificate, updated LLP sheets, records | Release date (**TAT clock stop**) |
| Return | Ship back, install or store | Ship date |

**Current industry context** `[REPORTED]`:
- IATA reports engine shop visit TATs of **up to ~300 days** for some new-generation engines and identifies
  bottlenecks in parts and capacity (IATA "Single aisle aircraft engines MRO" paper).
- IATA (with Oliver Wyman) estimated supply-chain problems would cost airlines **> USD 11 bn in 2025**, including
  surplus inventory holding (~USD 1.4 bn) and extra engine leasing (~USD 2.6 bn) — as reported in trade press.

## 5. MRO-side (repair station) internal workflow

For a Part 145 / EASA Part-145 organisation, the internal flow is roughly:
`Quote request → Customer RO → Receiving → Work order → T&E → Customer quote → Approval → Parts procurement →
Repair → Inspection → Final inspection / release → Shipping → Invoicing`.
Each organisation's procedures are defined in its approved **Repair Station Manual / Quality Control Manual**
(FAA) or **Maintenance Organisation Exposition (MOE)** (EASA). `[VERIFIED — 14 CFR Part 145; EU 1321/2014
Annex II]` `[NEEDS PROFESSIONAL VERIFICATION — manual content requirements]`

## 6. Warranty tracking

- Shops typically warrant repairs for a period or number of flight hours `[INDUSTRY PRACTICE]`; a premature
  failure after repair should trigger a **warranty claim** on the next RO.
- AeroTrack should detect "repeat removal within warranty" by comparing installation date / hours since last
  repair to warranty terms on the previous RO. `[ASSUMPTION]`

## 7. Reliability linkage

- **MTBUR** (mean time between unscheduled removals) and **MTBF** inform spare levels and repair forecasts.
- High **NFF rate** for a P/N indicates troubleshooting problems on the line, wasting repair spend.
- ATA Spec 2000 defines reliability data collection formats (Chapter 11). `[INDUSTRY PRACTICE — see file 09]`

## 8. Implications for AeroTrack

1. Model the **Repair Order** as a state machine with timestamps for every transition (needed for TAT).
2. Capture **teardown quote** details and an **approval** action with NTE logic.
3. Capture **outcome** (repaired/OH/NFF/BER/RAI/scrap/warranty) and **findings** text.
4. Attach the **release document metadata** and block "return to serviceable stock" until a release document
   record exists and P/N/S/N match (a *data-completeness* check, not an airworthiness decision).
5. Engine shop visits can reuse the RO model with sub-records for modules and LLPs (post-MVP).

## Sources

- FAA Order 8130.21J — https://www.faa.gov/regulations_policies/orders_notices/index.cfm/go/document.information/documentID/1044438
- 14 CFR Part 145 (Repair Stations) — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-H/part-145
- 14 CFR Part 43 (Maintenance, preventive maintenance, rebuilding, alteration) — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-C/part-43
- EASA Easy Access Rules for Continuing Airworthiness — https://www.easa.europa.eu/en/document-library/easy-access-rules/online-publications/easy-access-rules-continuing-airworthiness
- IATA, *Single aisle aircraft engines MRO* — https://www.iata.org/contentassets/85b59d951fc04c1c83fa2aab47824300/single-aisle-aircraft-engines-mro.pdf
- Aviation Week, *2025 Commercial Fleet and MRO Market Summary Report* — https://aviationweek.com/sites/default/files/2024-11/2025%20Commercial%20Fleet%20and%20MRO%20Market%20Summary%20Report.pdf
- Trade press on IATA USD 11 bn supply-chain cost estimate — https://avm-mag.com/aerospace-supply-chain-bottlenecks-continue-to-constrain-airlines
