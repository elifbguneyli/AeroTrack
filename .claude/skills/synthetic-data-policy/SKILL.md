---
name: synthetic-data-policy
description: "Rules and naming conventions for AeroTrack synthetic data (part numbers, serials, companies, registrations, people, documents, prices). Use when creating seed data, fixtures, examples or test data."
---
# Synthetic data policy

| Item | Convention | Example |
|---|---|---|
| Part number | `SYN-<family>-<5 digits>-<dash>` | SYN-HP-30421-03 |
| Serial number | `SYN-<family>-<4+ digits>` | SYN-HP-1187 |
| Batch/lot | `LOT-SYN-<yyyymm>-<nn>` | LOT-SYN-202603-07 |
| Aircraft registration | `XX-SYN<nn>` | XX-SYN07 |
| Company | Plausible name + "(fictional)" in display/seed notes | Mainline Aero Parts GmbH (fictional) |
| People | Fictional first names; emails `@example.com` / `@example.org` | can.k@example.com |
| Documents | `SYN-F1-<5>` (Form 1 style), `SYN-8130-<5>`; watermark "SYNTHETIC — NOT A REAL CERTIFICATE" | SYN-8130-55190 |
| Approval numbers | `XX.145.SYN<nn>` | XX.145.SYN01 |
| AWB / tracking | `000-SYN<5>` | 000-SYN00101 |
| Order numbers | `PO-YY-NNNN`, `RO-YY-NNNN`, `EO-YY-NNNN`, `SH-YY-NNNN`, `REQ-YY-NNNN`, `RFQ-YY-NNNN` | RO-26-0127 |
| Prices | Plausible but invented; USD base | 36,900.00 USD |

Rules:
- Real airport/country codes and real regulation/form names are allowed for realism.
- Real OEM product names, real tail numbers, real company names and real certificate scans are not.
- Seeds must be deterministic (fixed random seed) and reproduce the docs/11 scenario exactly.
- Never derive seed data from confidential sources.
