# Security incidents

## A secret may have leaked

Rotate it at once, following `docs/security-keys.md`. For `SESSION_SECRET`, skip the overlap step so
everyone is signed out. Then find how it leaked (a log, a screenshot, a shared file) and close that.

## Many failed sign-ins

Five wrong tries lock an account for 15 minutes, and rate limits slow repeated attempts
(`docs/rate-limits.md`). Look in `/admin/audit` for the pattern: one account (someone guessing a
password; tell the person) or many accounts from one place (an attack; block the address at the
load balancer).

## Someone saw records they shouldn't have

This is level 1.

1. Find who and what in `/admin/audit`. Every change to a record is logged, and so are FHIR reads and
   exports. Ordinary screen views of a record are not logged yet, so for those use the request logs
   (route, user and time per request).
2. Close the hole: revoke the account's sessions ("sign out everywhere") or disable the account.
3. Tell the clinical lead and the data protection officer. Egypt's data protection law has its own
   reporting rules and time limits; they decide who must be told.
4. Keep the audit lines; the hash chain shows they weren't changed.

## A patient asks for their data or to correct it

A patient's whole record can be exported as FHIR with `GET /api/fhir/Patient/{id}/everything`; the
patient can call it for their own record, and the export is logged. There is no download button on the
patient screens yet. Corrections go through their doctor, who edits the record; the change is logged.
