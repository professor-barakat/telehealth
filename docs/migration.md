
## Reconciliation report (T-105)

`GET /api/import/batches/{id}/reconcile` (admin; add `?format=csv` for a file, or use **Reconciliation** on the import history page) answers two questions for a committed or rolled-back batch:

1. **Was every source row accounted for?** For each kind of row it lists source rows, rows written, rows sent to quarantine and rows skipped as duplicates. `unaccounted` must be 0.
2. **Do the stored records match the file?** Lab results are compared by time taken and value, imaging studies by Study Instance UID. Anything in the file but not in the database is `missing_in_db`; anything tagged with the batch but not in the file is `extra_in_db`.

After a rollback the same report must show nothing left behind; any record still tagged with the batch is listed as `left_after_rollback`. `balanced` is true only when every count adds up and no difference was found.

An import no longer switches a hospital that is still being set up to live. An admin does that from **Organizations** once its checklist is complete (see `onboarding.md`).
