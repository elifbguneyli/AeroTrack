# 04 — International Shipping, Logistics and Customs for Aircraft Parts and Engines

> Evidence tags are defined in [README.md](README.md). **Customs, export-control and dangerous-goods rules are
> jurisdiction-specific and change frequently. Everything in this file that drives a real shipment decision is
> `[NEEDS PROFESSIONAL VERIFICATION]` by a licensed customs broker, export-compliance officer, and certified DG
> shipper.** AeroTrack should *record and checklist* these items, never *decide* them.

## 1. Shipping modes and service levels

| Mode | Typical use | Notes |
|---|---|---|
| Express courier (door-to-door) | Small/medium parts, AOG | Fast, tracked, weight/size limits `[INDUSTRY PRACTICE]` |
| Airline cargo – NFO (next flight out) / counter-to-counter | AOG | Fastest for urgent; requires drop-off/pick-up at airport |
| On-board courier (OBC) / hand carry | Critical AOG | Person travels with part as baggage; DG and customs limits apply |
| Standard air freight (consolidated) | Routine | Cheaper, slower |
| Road / sea freight | Engines on stands, landing gear, bulk | Engines often move by road or sea when not urgent; freighters for long-haul urgent |
| Company material (COMAT) | Airline ships own parts on own flights | Internal procedures; still subject to customs & DG rules `[INDUSTRY PRACTICE]` |

## 2. Shipping documents

| Document | Purpose |
|---|---|
| Commercial invoice (or pro-forma for no-sale moves such as repairs, exchanges, loans) | Customs value, description, HS code, origin, Incoterm, reason for export (sale / repair / return after repair / warranty / loan) |
| Packing list | Contents per package, weights, dimensions |
| Air Waybill (AWB) / House AWB / Bill of Lading / CMR | Transport contract and tracking |
| Release certificate copy (8130-3 / Form 1) | Travels with part (usually inside package; copy on outside pouch) `[INDUSTRY PRACTICE]` |
| Shipper's Declaration for Dangerous Goods | Required when shipment contains DG `[VERIFIED — IATA DGR]` |
| Export declaration (e.g., US AES/EEI filing; EU export declaration) | Export clearance `[NEEDS PROFESSIONAL VERIFICATION]` |
| Certificate of origin | Preferential duty where applicable |
| Temporary import / ATA Carnet / inward-processing documents | Goods entering for repair and re-export `[NEEDS PROFESSIONAL VERIFICATION]` |

## 3. Incoterms® 2020 (ICC)

Incoterms define which party pays for and bears risk for each leg. Common in aviation spares `[INDUSTRY PRACTICE]`:

| Term | Seller delivers | Typical aviation use |
|---|---|---|
| EXW (Ex Works) | At seller premises | Most common for distributor quotes; buyer arranges freight |
| FCA (Free Carrier) | To buyer's carrier at named place | Recommended alternative to EXW for exports |
| CPT / CIP | Seller pays carriage (CIP + insurance) to destination | Some OEM contracts |
| DAP (Delivered at Place) | At destination, not cleared for import | Exchange/AOG offers |
| DDP (Delivered Duty Paid) | At destination, import cleared & duties paid | Rare internationally for parts |

`[VERIFIED — ICC Incoterms rules overview]` AeroTrack should store Incoterm + named place on quotes, POs, ROs.

## 4. Customs classification and duty

### 4.1 Harmonized System (HS) codes — typical headings `[NEEDS PROFESSIONAL VERIFICATION]`
| Goods | Likely HS heading (HS 2022) |
|---|---|
| Turbojets, turbopropellers, other gas turbines and parts | 8411 |
| Parts of aircraft (of headings 8801, 8802 or 8806) | 8807 (formerly 8803 before HS 2022) |
| Aircraft piston engines | 8407 |
| Hydraulic pumps, valves, instruments, avionics | Classified by function in their own headings (e.g., 8413, 8481, 9026, 8526) — "parts of aircraft" heading often does **not** apply to general-purpose items |
| Tyres | 4011 |

Classification is a legal determination; mis-classification is a frequent compliance failure. `[INDUSTRY PRACTICE]`

### 4.2 Civil aircraft duty relief
- The **WTO/GATT Agreement on Trade in Civil Aircraft (1979)** provides duty-free treatment for civil aircraft and
  many civil aircraft parts among signatories. `[VERIFIED — WTO/GATT documents]`
- **United States:** duty-free entry of civil aircraft parts generally requires a certification that the goods are
  for use in civil aircraft (19 CFR 10.183; HTSUS special program indicator "C"). `[NEEDS PROFESSIONAL VERIFICATION]`
- **European Union:** relief from customs duty for goods for civil aircraft is provided in the Combined
  Nomenclature (Reg. (EEC) 2658/87, preliminary provisions), generally conditioned on an authorised release
  certificate (EASA Form 1 or equivalent) or end-use authorisation. `[VERIFIED — EUR-Lex CN text mentions relief
  for civil aircraft and parts]` `[NEEDS PROFESSIONAL VERIFICATION — exact conditions; equivalent certificates]`
- **VAT / import taxes** are separate from duty; airlines may be eligible for zero-rating in some jurisdictions.
  `[NEEDS PROFESSIONAL VERIFICATION]`

### 4.3 Repairs abroad — special customs procedures
Parts exported for repair and re-imported can often benefit from procedures that limit duty to the value of the
repair (e.g., US HTSUS 9802 "goods returned after repair"; EU **outward processing** and **inward processing**).
`[NEEDS PROFESSIONAL VERIFICATION]` These require consistent documentation of P/N, S/N, export reference and
repair invoice — a strong reason for AeroTrack to link export shipment ↔ RO ↔ return shipment.

### 4.4 Customs valuation of no-charge moves
Exchange units, warranty replacements, loans and repairs still need a declared **customs value** even when no sale
occurs. `[INDUSTRY PRACTICE]` `[NEEDS PROFESSIONAL VERIFICATION]`

## 5. Export controls and sanctions

| Regime | Applies to | Notes |
|---|---|---|
| **US Export Administration Regulations (EAR)** — Commerce Control List | Most civil aircraft parts and engines of US origin or containing US content | Many civil aircraft parts fall under **ECCN 9A991** ("aircraft n.e.s., gas turbine engines and parts"); some under 600-series or 9A6xx if specially designed for military `[VERIFIED — Federal Register EAR revisions; BIS Part 772]` |
| **US ITAR** (USML) | Defense articles | Military aircraft parts; strict licensing `[NEEDS PROFESSIONAL VERIFICATION]` |
| **EU Dual-Use Regulation (EU) 2021/821** | Dual-use items from the EU | Some engine/avionics items `[NEEDS PROFESSIONAL VERIFICATION]` |
| **Sanctions / embargoes** (e.g., OFAC, EU, UK, UN) | Destination country, end-user, end-use | Aviation parts to sanctioned countries/entities are heavily restricted; restricted-party screening is standard `[NEEDS PROFESSIONAL VERIFICATION]` |

**AeroTrack scope:** store ECCN / export classification as a *user-entered* field on the Part; require a
"restricted-party screening done" checkbox + reference on international shipments; never auto-clear.

## 6. Dangerous goods (DG / Hazmat) in aviation spares

Many aircraft parts are regulated as dangerous goods for air transport under the **ICAO Technical Instructions**
and **IATA Dangerous Goods Regulations (DGR)**; US shipments also under 49 CFR (HMR). `[VERIFIED — IATA DGR;
PHMSA]` Typical examples `[NEEDS PROFESSIONAL VERIFICATION for UN numbers and packing instructions]`:

| Item | Typical DG classification |
|---|---|
| Aircraft engines (fuel residue) | **UN 3166** "Engines, internal combustion…" class 9 (PHMSA interpretation 98-0051; note recent UN 3166 sub-entries for flammable liquid/gas powered engines) `[VERIFIED — PHMSA interpretation]` |
| Chemical oxygen generators | UN 3356 — heavily restricted |
| Oxygen cylinders | UN 1072 |
| Fire extinguisher bottles | UN 1044 |
| Lithium batteries (ELTs, emergency lights) | UN 3090/3091/3480/3481 |
| Life rafts / escape slides (inflation cylinders) | UN 2990 / UN 3072 |
| Paints, sealants, adhesives, solvents | Class 3 flammable liquids (various) |
| Hydraulic fluid, some greases | Possibly regulated depending on composition |

Only trained, certified staff may prepare DG shipments. AeroTrack should flag parts with a `hazmat` attribute and
require a DG declaration reference on the shipment. `[ASSUMPTION]`

## 7. Packaging & handling

- ATA Spec 300 is the industry specification for packaging of airline supplies (reusable containers for
  rotables). `[INDUSTRY PRACTICE]` `[NEEDS PROFESSIONAL VERIFICATION — current revision]`
- ESD-sensitive avionics need ESD packaging; engines ship on stands with preservation; LLPs with records package.
- Packaging damage at receipt is a major quality finding and a reason for quarantine. `[INDUSTRY PRACTICE]`

## 8. End-to-end international shipment flow (component repair, export & re-import)

```
RO created ─► Export check (ECCN, sanctions screening, DG?) ─► Pro-forma invoice (reason: "repair & return")
     ─► Book carrier, AWB ─► Export declaration ─► In transit ─► Import at shop country (temporary admission /
         inward processing) ─► Repair ─► Re-export from shop country ─► Import at owner country
         (returned-after-repair: duty on repair value only, where applicable) ─► Receiving inspection
```

Each arrow is a timestamped event in AeroTrack; customs holds and their reasons should be captured (customs
delays are a major contributor to "logistics TAT").

## 9. Data requirements (derived)

`Shipment` (direction, mode, carrier, AWB/tracking, Incoterm + place, reason for movement, linked PO/RO/EO,
origin/destination, ship date, ETA, actual delivery, customs status, customs entry ref, DG flag, DG declaration
ref, ECCN/export classification snapshot, screening ref, packages, weights, declared value + currency, documents).

## Sources

- ICC Incoterms® rules — https://iccwbo.org/business-solutions/incoterms-rules/
- WTO/GATT Agreement on Trade in Civil Aircraft documents — https://www.wto.org/gatt_docs/English/SULPDF/90130011.pdf
- EU Combined Nomenclature, Regulation (EEC) 2658/87 — https://eur-lex.europa.eu/legal-content/en/ALL/?uri=CELEX%3A31987R2658
- 19 CFR 10.183 (US duty-free civil aircraft) — https://www.ecfr.gov/current/title-19/section-10.183 *(not re-fetched in session)*
- US BIS Export Administration Regulations — https://www.bis.gov/regulations/ear/772
- Federal Register, EAR CCL revisions (ECCN 9A991) — https://www.federalregister.gov/documents/2013/10/04/2013-23496/revisions-to-the-export-administration-regulations-ear-to-make-the-commerce-control-list-ccl-clearer
- PHMSA interpretation 98-0051 (aircraft engines = UN 3166) — https://www.phmsa.dot.gov/regulations/title49/interp/98-0051
- IATA DG overview — https://www.iata.org/en/publications/newsletters/iata-knowledge-hub/what-you-need-to-know-about-the-transport-of-dangerous-goods-by-air/
- IATA DGR 66th edition addendum (UN 3166 entries) — https://www.iata.org/contentassets/b08040a138dc4442a4f066e6fb99fe2a/dgr-66-addendum-1---en.pdf
