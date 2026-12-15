# Hospital migration playbook (T-183)

Step by step for bringing one hospital's existing patients, lab results and imaging onto the
platform. The tools are built and tested; the playbook was written from them and needs its first run
with the pilot hospital (T-139 on staging, then T-153 in production) to be checked and corrected.

Related pages: `onboarding.md` (setting up the organization), `migration.md` (the reconciliation
report), `mpi.md` (matching and merging patients), `labs.md`.

## What can be imported

| Source | Format | Goes into |
|---|---|---|
| The hospital's HIS | FHIR R4 Bundle (JSON) | Patients, lab results, imaging studies |
| HIS or lab system | HL7 v2 messages (ADT for patients, ORU for results) | Patients, lab results |
| Spreadsheets | CSV of patients, lab results, or imaging studies | Patients, lab results, imaging studies |
| PACS | DICOM files, or a DICOMweb server (`/api/import/dicomweb`) | Imaging studies (the index, not the images) |

## Before: two weeks out

1. **Agree what moves.** With the hospital's IT and medical records leads: which years, which
   departments, which result types. Write it down; it is what reconciliation is checked against.
2. **Legal basis.** The hospital is the data controller. Have the data sharing agreement signed and
   the patients' notice in place before any real file is copied.
3. **Set up the organization** in `/admin/organizations` (`onboarding.md`). Don't switch it live yet.
4. **Get sample files** (10 to 50 rows of each kind, de-identified if possible) and take them through
   the import steps on `/admin/import` (organization, source, column mapping, preview) without
   importing. This shows format problems early.
5. **Map lab codes.** Every local lab code must map to LOINC. The preview lists the ones it doesn't
   know; map them there once and every later import reuses them. Ask the hospital's lab
   lead to check the mappings: a wrong mapping files results under the wrong test.

## Dry run on staging (T-139)

Use a full copy of the real files, on staging, never on production first.

1. Import in this order: **patients first**, then lab results, then imaging. Results attach to patients
   by national ID or hospital record number (MRN), so the patients must be there.
2. For each file: preview → read the counts → decide the review rows → import.
   - *New*: a patient not on the platform yet; will be created.
   - *Matched*: found an existing patient by national ID or MRN.
   - *Review*: a likely match by name, birth date, sex and mobile (score 0.8 or more) that a person must
     decide. Default if nobody decides: quarantine.
   - *Duplicate*: already on the platform (same result at the same time, or same study UID); skipped.
   - *Rejected*: a row with errors (bad national ID, impossible date, unknown unit). It goes to
     quarantine; fix the source and import those rows again.
3. **Quarantine.** Rows held back wait on the quarantine page (`/admin/import/quarantine`) with the reason. A patient's
   results wait with them until the patient is resolved.
4. **Reconcile** every committed batch from the import history page (`migration.md`). `unaccounted` must be 0 and `balanced` true.
   Any `missing_in_db` row is a bug: stop and find out why.
5. **Spot-check by hand.** Pick 20 patients at random, open them on the platform and in the hospital's
   system side by side: name, birth date, last five results with units, imaging list.
6. **Time it.** Note how long each file took. Large files are imported in one request for now
   (T-026 is not built), so very large files must be split.
7. **Practise the rollback** on one batch. A rollback removes everything that batch added. Batches
   that came later and added to the same patients must be rolled back first; the screen says which.

Write down every problem found and how it was fixed. That list is the checklist for production.

## Go-live day (T-153)

1. Freeze changes in the hospital's system for the export window, or agree a cut-off time and import
   anything after it as a second, small batch the next day.
2. Back up the production database.
3. Import in the same order as the dry run, with the same mappings. Reconcile each batch before the next.
4. Resolve the quarantine and the review rows with the hospital's medical records officer. Merges are
   logged with the reason (`mpi.md`).
5. Spot-check 20 patients again.
6. Switch the organization live in `/admin/organizations` once its checklist is complete.
7. Keep the export files encrypted and access-limited until the agreed retention time ends, then
   delete them and note the date.

## When to stop

Stop and roll back the batch if any of these happens:

- Reconciliation shows `missing_in_db`, or `unaccounted` above 0.
- A spot-check finds a result under the wrong patient or the wrong test.
- More than a few percent of rows land in review or quarantine: usually a mapping or format problem
  that should be fixed at the source, not by hand.

## After

- Patients get their sign-in details through the hospital's agreed channel, not from a bulk import.
- Partner API keys and webhooks for ongoing results (instead of more file imports) are set up as in
  `onboarding.md`.
- Old import batches hold copies of source rows (`security-keys.md`). Clear them when the retention
  time ends.
