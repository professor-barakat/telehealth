# Master patient index (T-090)

One person should have one record. Records get duplicated when a patient signs up twice, or when a hospital import creates a record before the patient registers.

## How a pair is judged

`src/lib/mpi.ts` (`scorePair`) decides:

| Evidence | Result |
| --- | --- |
| Same valid national ID | Same person |
| Same record number at the same hospital | Same person |
| Two different valid national IDs | Two people, whatever the names say |
| Close name + same birth date (+ same gender, + same mobile) | Score 0 to 1; 0.8 or more goes to review |
| Different birth date and no shared mobile | Not compared |

A score never merges records by itself. A person reviews every pair. The thresholds match the import pipeline (`src/server/migration/pipeline.ts`).

The scan only compares records inside blocks (same birth date, or same mobile), so it stays fast as the index grows.

## Review and merge

- Admin page: **Duplicate patients** (`/admin/patients`). It shows identity facts only: name, birth date, gender, the last 4 digits of the national ID and the last 3 of the mobile. No clinical content, in line with the RBAC rule that admins never read clinical records.
- **Merge** (`POST /api/admin/mpi/merge`) runs in one transaction:
  - every appointment, triage, intake form, document, observation, imaging study, prescription, follow-up, reminder, AI output, chat message, lab order, consent record and waitlist entry moves to the kept record
  - hospital identifiers move too
  - allergies, conditions and medicines are joined without repeats
  - the national ID, MRN, blood type and mobile fill in only where the kept record has none
  - the other account is switched off and signed out everywhere
  - a `PatientMerge` row keeps what moved and why, and the audit chain records it
- It refuses two different national IDs, two different platform MRNs, or two different birth dates (fix the wrong one first).
- **Different people** (`POST /api/admin/mpi/not-duplicate`) hides the pair from future scans.
- The merged record stays as an empty shell with `mergedIntoId`, so old links still work: `resolvePatientId` follows it, and FHIR `Patient/{old id}` returns `active: false` with a `replaced-by` link.

## Lookup

`GET /api/mpi/lookup?system=national_id|mrn|hospital_mrn&value=...&hospitalId=...` (doctor or admin) returns the live record's id and name, following any merge. Every lookup is audited.

## Not built

Undoing a merge from the UI. The `PatientMerge` row has what is needed to write it later.
