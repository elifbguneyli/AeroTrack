# 06 — Regulatory Requirements and Documentation (FAA / EASA)

> **Read this first:** AeroTrack is an educational prototype and **does not** perform or support any regulated
> function (maintenance release, airworthiness determination, conformity certification, continuing-airworthiness
> management). This file explains the regulatory landscape so the software can *respect* it — e.g., by storing
> the right documents and avoiding misleading features. Items marked `[NEEDS PROFESSIONAL VERIFICATION]` must be
> confirmed by qualified aviation-regulatory professionals. Regulations are amended frequently; always check the
> current consolidated text.

## 1. Regulatory map

### United States — FAA (14 CFR)
| Rule / guidance | Subject | Relevance |
|---|---|---|
| 14 CFR **Part 21** | Certification of products and articles; production approvals (PC, PMA, TSOA); export airworthiness approvals | Origin of "new" parts and 8130-3 for new articles `[VERIFIED]` |
| 14 CFR **Part 43** | Maintenance, preventive maintenance, rebuilding, alteration; record content (§43.9); life-limited parts (§43.10) | What a repair record must contain; LLP record/control `[VERIFIED]` |
| 14 CFR **Part 45** | Identification and registration marking | Part marking, PMA marking `[VERIFIED]` |
| 14 CFR **Part 145** | Repair stations | Who may repair and release components; quality system, capability lists, records `[VERIFIED]` |
| 14 CFR **Part 91 / 121 / 135** | Operating rules; maintenance programme & records for operators | Operator responsibilities, record retention `[NEEDS PROFESSIONAL VERIFICATION]` |
| **FAA Order 8130.21** (current: 8130.21J) | Completion and use of FAA Form 8130-3 | Form content & meaning `[VERIFIED]` |
| **AC 20-62E** | Eligibility, quality and identification of aeronautical replacement parts | Acceptable documentation & due diligence for parts `[VERIFIED]` |
| **AC 21-29D** | Detecting and reporting Suspected Unapproved Parts; FAA Form 8120-11 | SUP detection and reporting `[VERIFIED]` |
| **AC 00-56B** | Voluntary Industry Distributor Accreditation Program | Distributor accreditation (e.g., ASA-100) `[VERIFIED]` |
| **Airworthiness Directives (ADs)** — 14 CFR Part 39 | Mandatory corrective actions | AD status is part of used-part documentation `[VERIFIED — AC 20-62E §10]` |

### European Union — EASA
| Rule | Subject | Relevance |
|---|---|---|
| **Regulation (EU) No 748/2012** (Part-21) | Initial airworthiness; design & production organisations; EASA Form 1 for new parts | Origin of new parts `[VERIFIED — EASA regulation library]` |
| **Regulation (EU) No 1321/2014** (Part-M, Part-ML, Part-145, Part-66, Part-147, Part-CAMO, Part-CAO) | Continuing airworthiness | Maintenance organisations, release of components (EASA Form 1), CAMO responsibilities, component acceptance `[VERIFIED]` |
| Part-145 | Approved maintenance organisations | Component maintenance & release; MOE `[VERIFIED]` |
| Part-M / Part-CAMO component acceptance rules (e.g., M.A.501 / 145.A.42) | Classification & acceptance of components | Which documents make a component acceptable `[NEEDS PROFESSIONAL VERIFICATION — exact paragraph references in current Easy Access Rules]` |

### Bilateral recognition
- **US–EU Bilateral Aviation Safety Agreement (BASA)** with its **Maintenance Annex** and **Maintenance Annex
  Guidance (MAG)** define how FAA Part 145 stations hold EASA approval and issue dual-release 8130-3 forms, and how
  EASA Part-145 organisations release parts for US-registered aircraft. `[REPORTED — ARSA/ASA]`
  `[NEEDS PROFESSIONAL VERIFICATION — current MAG change level and wording]`
- Similar bilateral agreements exist with Transport Canada, UK CAA, ANAC Brazil, CAAC, etc. Acceptance of a foreign
  release certificate depends on the specific agreement. `[NEEDS PROFESSIONAL VERIFICATION]`

### Other relevant regulatory domains (non-airworthiness)
- Customs (national customs codes; WTO civil aircraft agreement) — file 04.
- Export controls & sanctions (US EAR/ITAR, EU 2021/821, OFAC/EU/UK sanctions) — file 04.
- Dangerous goods (ICAO TI, IATA DGR, 49 CFR) — file 04.
- Data protection (e.g., GDPR) for personal data of employees/contacts — relevant even for a prototype if real
  users log in. `[NEEDS PROFESSIONAL VERIFICATION]`

## 2. Key documents and what they certify

| Document | Who issues | Certifies | AeroTrack treatment |
|---|---|---|---|
| FAA Form 8130-3 | FAA PAH/designee (new); Part 145 repair station or air carrier (after maintenance) | Conformity to approved design & condition for safe operation (new) **or** approval for return to service after maintenance | Store metadata + synthetic file; never generate |
| EASA Form 1 | Part-21G POA (new); Part-145/CAO (maintenance) | Same concepts under EU rules | Same |
| Maintenance record / work order per §43.9 | Person performing maintenance | Description of work, date, name, signature, approval | Store as document |
| Certificate of Conformity | Manufacturer / distributor | Conformance to spec (standard parts/materials) | Store |
| Airworthiness Directive compliance record | Operator / CAMO | AD compliance status | Out of MVP scope; free-text note only |
| LLP back-to-birth records | Successive owners/shops | Life used since new | Store documents; display counters as *entered data* |
| SUP report (FAA Form 8120-11) | Anyone | Suspicion of unapproved part | Out of MVP; provide "quarantine as suspect" status + link to FAA guidance |

## 3. Record-keeping expectations (high level)

- Maintenance records must include the content in §43.9 (description of work, completion date, name of person,
  signature/certificate) `[VERIFIED — 14 CFR §43.9]`.
- Repair stations must keep records of work performed and make them available; retention periods are defined in
  Part 145 (e.g., §145.219: at least 2 years) `[NEEDS PROFESSIONAL VERIFICATION]`.
- EASA Part-145 organisations have record-retention requirements (commonly cited as 3 years from release)
  `[NEEDS PROFESSIONAL VERIFICATION]`.
- Operators must retain certain records (e.g., LLP status, AD status) until the part is permanently removed or
  for specified periods `[NEEDS PROFESSIONAL VERIFICATION]`.

**AeroTrack design consequences:** immutable audit trail; soft-delete only; document versioning; configurable
retention policy; exportable record bundles per serial number.

## 4. Electronic records and signatures

Both the FAA and EASA accept electronic records/signatures under defined conditions (e.g., FAA AC 120-78A on
electronic signatures, recordkeeping and manuals; EASA guidance on electronic certificates). Digital 8130-3/Form 1
initiatives exist in industry. `[NEEDS PROFESSIONAL VERIFICATION — applicability, current AC revision]`
AeroTrack's e-signatures (approvals) are **business approvals only**, not regulatory signatures.

## 5. What AeroTrack must NOT do (guardrails for the agent team)

1. Must not issue, fill, or print 8130-3, EASA Form 1, or any certificate as if official.
2. Must not label any part "airworthy", "eligible for installation" or "approved for return to service".
   Use neutral terms: *"Documents complete"*, *"Documents missing"*, *"Data mismatch"*.
3. Must not compute LLP remaining life as authoritative; label as "user-entered data, informational".
4. Must not decide customs classification, export licensing, or DG classification.
5. Must display a persistent disclaimer: "Educational prototype — not for operational or airworthiness use."
6. Must use only synthetic data.

## 6. Checklist of items requiring professional verification before any real-world use

| # | Item | Professional |
|---|---|---|
| R1 | Which release certificates are acceptable for a given aircraft registry & operator | Airworthiness / quality manager |
| R2 | Current FAA–EASA MAG requirements for dual release | Part 145 quality manager |
| R3 | Record retention periods per role (operator, repair station, distributor) | Quality / legal |
| R4 | LLP traceability sufficiency | Powerplant engineer / CAMO |
| R5 | Interchangeability / eligibility of alternates & PMA parts | Engineering |
| R6 | HS classification, duty relief eligibility, end-use authorisations | Licensed customs broker |
| R7 | ECCN / ITAR jurisdiction, licence requirements, sanctions | Export compliance officer |
| R8 | DG classification and packing | Certified DG shipper |
| R9 | Electronic signature acceptability | Quality / regulator liaison |
| R10 | Personal data handling | Data protection officer |

## Sources

- 14 CFR Part 21 — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-C/part-21
- 14 CFR Part 43 — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-C/part-43
- 14 CFR Part 45 — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-C/part-45
- 14 CFR Part 145 — https://www.ecfr.gov/current/title-14/chapter-I/subchapter-H/part-145
- FAA Order 8130.21J — https://www.faa.gov/regulations_policies/orders_notices/index.cfm/go/document.information/documentID/1044438
- FAA Form 8130-3 page — https://www.faa.gov/forms/index.cfm/go/document.information/documentID/186171
- FAA AC 20-62E — https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentid/780198
- FAA AC 21-29D — https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentID/1029789
- FAA AC 00-56B — https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentID/1027607
- EASA Reg. (EU) 1321/2014 — https://www.easa.europa.eu/en/document-library/regulations/commission-regulation-eu-no-13212014
- EASA Easy Access Rules for Continuing Airworthiness — https://www.easa.europa.eu/en/document-library/easy-access-rules/online-publications/easy-access-rules-continuing-airworthiness
- EASA Initial Airworthiness / Part-21 (Reg. 748/2012) — https://www.easa.europa.eu/en/regulations/initial-airworthiness *(landing page not re-fetched in session)*
- ARSA/AIA/GAMA letter on MAG & 8130-3 — http://arsa.org/wp-content/uploads/2012/09/AIA-ARSA-GAMA-Letter-to-FAA-MAG-Changes-to-8130-3-FINAL.pdf
- FAA AC 120-78A (electronic signatures/records) — https://www.faa.gov/regulations_policies/advisory_circulars *(search "120-78"; not re-fetched in session)*
