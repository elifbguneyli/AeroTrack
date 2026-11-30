# 02 — Aircraft Spare Parts Management, Identification, Traceability and Documentation

> Evidence tags are defined in [README.md](README.md).

## 1. Identification fundamentals

| Identifier | Meaning | Notes for software |
|---|---|---|
| **Part Number (P/N)** | Identifies a part design/configuration, assigned by the design holder (OEM or PMA holder) | Same P/N may have dash-number variants (`-01`, `-02`) that are *not* automatically interchangeable `[INDUSTRY PRACTICE]` |
| **Manufacturer code (CAGE / NCAGE)** | Identifies the manufacturer | P/N is unique only *together with* the manufacturer code `[INDUSTRY PRACTICE]` |
| **Serial Number (S/N)** | Identifies an individual unit | Required for rotables, LLPs, engines; S/N + P/N + manufacturer = unique unit |
| **Batch / Lot number** | Identifies a production lot | Used for consumables, raw materials, chemicals |
| **Shelf-life / expiry date** | Cure date or expiry for elastomers, sealants, chemicals | Must block issue of expired stock `[INDUSTRY PRACTICE]` |
| **Modification status / SB status** | Which service bulletins (SBs) or modifications are embodied | Affects interchangeability and eligibility |
| **ATA chapter** | System classification (e.g., 29 Hydraulic Power, 32 Landing Gear, 72 Engine) per ATA iSpec 2200 numbering | Useful for reporting and search `[INDUSTRY PRACTICE]` |

**Part marking.** US rules require identification marking of products and parts (14 CFR Part 45), and PMA parts
are marked "FAA-PMA" with the holder's identification. `[VERIFIED — AC 20-62E; 14 CFR §45.15]` Life-limited parts
must be marked or otherwise controlled when removed (§43.10). `[VERIFIED]`

## 2. Interchangeability

- **Interchangeable** (two-way), **one-way interchangeable** (new P/N can replace old, not vice versa), and
  **non-interchangeable** relationships are defined by the design holder in the Illustrated Parts Catalogue (IPC)
  and service bulletins. `[INDUSTRY PRACTICE]`
- Eligibility of a part for a specific aircraft/engine model depends on type design data, modification status and
  approvals — **this is an airworthiness determination** and must remain a human decision.
  `[NEEDS PROFESSIONAL VERIFICATION]`

**AeroTrack:** may store *reference* alternate P/N lists (user-entered, flagged "for sourcing only") but must not
assert installation eligibility.

## 3. Part classes and their tracking needs

| Class | Tracking level | Typical records |
|---|---|---|
| Consumable / expendable | Quantity + batch/lot | CoC, batch cert, shelf life |
| Rotable (repairable) | Serialized | Release cert per shop visit, repair history, TSN/CSN, TSO/CSO |
| Life-limited part (LLP) | Serialized + life accounting | Back-to-birth records of cycles/hours since new; life limit; current status `[VERIFIED — 14 CFR 43.10; AC 20-62E §10]` |
| Engine / APU | Serialized module + LLP stack | Engine log book, shop visit reports, LLP sheets, AD status |
| Tooling / test equipment | Serialized | Calibration certificates and due dates |

Common life/usage counters (all should be stored as data, not computed by AeroTrack for airworthiness):
**TSN** (time since new), **CSN** (cycles since new), **TSO/CSO** (since overhaul), **TSR/CSR** (since repair),
**TSI** (since installation). `[INDUSTRY PRACTICE]`

## 4. Condition codes (commercial convention)

Condition codes are **commercial** labels used in quotes and inventory; they are not regulatory categories.
The authoritative status is what the release document certifies. `[INDUSTRY PRACTICE]`

| Code | Meaning |
|---|---|
| NE | New (from OEM/PMA, with manufacturer certification) |
| NS | New surplus (unused, from surplus stock; trace varies) |
| FN | Factory new (some vendors' synonym for NE) |
| OH | Overhauled |
| SV | Serviceable (repaired / inspected / tested) |
| RP / RE | Repaired |
| IT / TST | Inspected / tested |
| AR | As removed (unknown condition, not serviceable) |
| US / RPBL | Unserviceable / repairable |
| BER | Beyond economical repair |
| SCR | Scrap (mutilated, not to be returned to service) |

## 5. Release / airworthiness documents

| Document | Issued by | Purpose |
|---|---|---|
| **FAA Form 8130-3, Authorized Release Certificate (Airworthiness Approval Tag)** | FAA production approval holders, designees, or Part 145 repair stations (maintenance release) | Identifies a part and its status (new or after maintenance) `[VERIFIED — FAA Order 8130.21; 8130-3 FAQ]` |
| **EASA Form 1, Authorised Release Certificate** | EASA Part-21 Subpart G production organisations (new) or Part-145 / Part-CAO maintenance organisations (used) | EU equivalent of 8130-3 `[VERIFIED — EU 1321/2014 & 748/2012, EASA]` |
| **Dual release** | US Part 145 stations also approved by EASA issue 8130-3 with EASA release statement | Per the FAA–EASA Maintenance Annex Guidance (MAG) `[REPORTED — ARSA/ASA commentary]` `[NEEDS PROFESSIONAL VERIFICATION — current MAG revision]` |
| **Transport Canada Form One, UK CAA Form 1, other CAA forms** | Other authorities | Acceptance depends on bilateral agreements `[NEEDS PROFESSIONAL VERIFICATION]` |
| **Certificate of Conformity (CoC)** | Manufacturer / distributor | Conformity to P/N; for standard parts & materials |
| **Maintenance records / work order / shop findings report** | Repair station | Describes work performed (14 CFR 43.9 content) `[VERIFIED — AC 20-62E references §43.9]` |
| **Trace documents** | Previous owners/operators | "Non-incident statement", last operator, removal tag, back-to-birth for LLPs `[INDUSTRY PRACTICE]` |

### AC 20-62E — what counts as positive identification (summary)
AC 20-62E lists methods to identify acceptable replacement parts, including FAA Form 8130-3, documentation from
production approval holders (PMA/TSO markings, direct-ship authority), repair-station maintenance records meeting
§43.9, and appropriate foreign certificates under bilateral agreements. For **used parts** it suggests evidence such
as AD status, life status (time/cycles), and identity of the person removing the part, and it flags **unusual
circumstances** (parts from salvaged, accident/incident, military surplus or non-certificated sources) that must be
identified. `[VERIFIED — AC 20-62E CHG 1, §§9–10]`

### Key 8130-3 / Form 1 data fields worth capturing (as metadata, not as forms issued by AeroTrack)
Form tracking number, issuing organisation & approval number, work order/contract, item, description, P/N,
quantity, S/N/batch, status/work (e.g., *New, Overhauled, Repaired, Inspected/Tested, Modified*), remarks, approval
type (conformity vs return-to-service), authorised signature name/date. `[VERIFIED — field list summarised from
FAA Order 8130.21 and EASA Form 1 completion instructions]` `[NEEDS PROFESSIONAL VERIFICATION — exact block
numbering differs by form revision]`

> **AeroTrack must never generate or "issue" 8130-3/Form 1 documents.** It only stores uploaded synthetic copies
> and their metadata, checks that metadata matches the inventory record, and flags mismatches.

## 6. Traceability concepts

- **Back-to-birth traceability**: unbroken chain of records from manufacture to present — essential for LLPs and
  highly valued for engines and high-value rotables. `[INDUSTRY PRACTICE]`
- **Chain of custody**: each owner/handler and transfer documented (ASA-100 accredited distributors maintain this).
  `[VERIFIED — FAA AC 00-56B / ASA-100]`
- **Suspected Unapproved Parts (SUP)**: parts suspected of not being produced or maintained per approved data;
  reported in the US on FAA Form 8120-11. Warning signs include unusually low price, unusually short lead time when
  supply is scarce, missing/altered paperwork, odd markings. `[VERIFIED — FAA AC 21-29D]`
- **Real-world example**: in 2023 EASA, FAA and UK CAA issued SUP alerts after CFM56 parts distributed by
  AOG Technics were found with **falsified Authorized Release Certificates**. `[VERIFIED — EASA SUP notice]`
  Press reports later described >60,000 parts sold with forged certificates. `[REPORTED]`

## 7. Inventory management practices

| Practice | Description |
|---|---|
| Stock locations & bins | Warehouse → zone → bin; outstation stocks; AOG kits `[INDUSTRY PRACTICE]` |
| Status segregation | Serviceable, unserviceable (repairable), quarantine, scrap — physically and in system `[INDUSTRY PRACTICE]` |
| Min/max & reorder point | For consumables and expendables |
| Rotable pool sizing | Based on removal rate (MTBUR), repair TAT, fleet size and target service level `[INDUSTRY PRACTICE]` |
| Shelf-life control | FEFO (first-expiry-first-out) issuance |
| Cycle counts | Periodic count of high-value/serialized stock |
| Documents attached to stock | Each serviceable unit has its release cert; missing cert ⇒ cannot be issued `[INDUSTRY PRACTICE]` |
| Mutilation / scrapping | Scrap parts should be mutilated to prevent re-entry into the supply chain `[INDUSTRY PRACTICE]` `[NEEDS PROFESSIONAL VERIFICATION]` |

## 8. Data requirements for AeroTrack (derived)

- `Part` (P/N, manufacturer code, description, ATA chapter, class, serialized?, shelf-life?, LLP?, unit of measure)
- `PartAlternate` (P/N A ↔ P/N B, type: two-way / one-way, source reference, "for sourcing only" flag)
- `InventoryUnit` (P/N, S/N or batch, quantity, condition code, status, location, owner, TSN/CSN/TSO/CSO,
  expiry, linked documents)
- `Document` (type, number, issuer, issue date, linked unit/order, file, extracted metadata, verification status)
- `UnitEvent` (timestamped history: received, inspected, issued, installed, removed, shipped, repaired, scrapped)

## Sources

- FAA AC 20-62E (and CHG 1) — https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_20-62E_CHG_1.pdf
- FAA Order 8130.21J (completion of Form 8130-3 under Part 21) —
  https://www.faa.gov/regulations_policies/orders_notices/index.cfm/go/document.information/documentID/1044438
- FAA Form 8130-3 FAQ — https://www.faa.gov/sites/faa.gov/files/other_visit/aviation_industry/designees_delegations/resources/8130-3QA.pdf
- FAA AC 21-29D, Detecting and Reporting Suspected Unapproved Parts —
  https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentID/1029789
- EASA SUP notice — Aircraft parts distributed by AOG Technics —
  https://www.easa.europa.eu/en/domains/aircraft-products/suspected-unapproved-parts/aircraft-parts-distributed-aog-technics
- EASA Continuing Airworthiness (Reg. (EU) 1321/2014) — https://www.easa.europa.eu/en/regulations/continuing-airworthiness
- 14 CFR Part 45 — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-C/part-45
- 14 CFR §43.9, §43.10 — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-C/part-43
- FAA AC 00-56B / ASA-100 — https://www.aviationsuppliers.org/asa-100
- ASA commentary on dual-certificated repair stations —
  https://aviation-suppliers.org/2017/10/15/does-a-dual-certificated-part-145-repair-station-need-documentation-for-parts-or-can-it-inspect-them-prior-to-installation/
