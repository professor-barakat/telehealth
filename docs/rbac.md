# Roles and permissions (T-033)

There are six kinds of user: patient, doctor, nurse, receptionist, lab staff and admin. Partner systems sign in with an API key, and the scheduler with a secret token.

The table in `src/lib/rbac.ts` is the source of truth. `tests/unit/rbac.test.ts` reads every API route file and fails when the code and the table disagree, when a route has no guard and is not on the public list, or when an admin can reach a clinical route.

## What each role can do

Nurses and receptionists (T-104) work for the doctors an admin assigns them to and only see those doctors' appointments. Reception sees names, file numbers and phone numbers but no reason for visit, triage or allergies. A nurse sees those, but not the full record.

| Capability | Patient | Doctor | Nurse | Reception | Lab | Admin |
|---|---|---|---|---|---|---|
| Book and manage own appointments | yes | - | - | - | - | - |
| Symptom triage, intake and AI chat about own record | yes | - | - | - | - | - |
| Read a patient's record (with an appointment) | - | yes | - | - | - | - |
| Write SOAP notes, prescriptions and follow-ups | - | yes | - | - | - | - |
| Order lab tests | - | yes | - | - | - | - |
| Book a lab visit or home visit for own order | yes | - | - | - | - | - |
| Assign, collect and enter results for own lab's orders | - | - | - | - | yes | - |
| Export own or treated patient's record as FHIR | yes | yes | - | - | - | - |
| Manage users, API keys and webhooks | - | - | - | - | - | yes |
| Import data from other hospitals | - | - | - | - | - | yes |
| Read the audit log and AI monitoring | - | - | - | - | - | yes |
| Read any clinical content | - | - | - | - | - | - |
| See their doctors' day and check patients in | - | - | yes | yes | - | - |
| Record vital signs (abnormal ones notify the doctor) | - | - | yes | - | - | - |
| Book, move and cancel for their doctors' patients | - | - | - | yes | - | - |

Admins run the platform but never read clinical content. That is on purpose: the person who manages accounts should not also be able to browse records.

## Row-level rules

- A patient only reaches their own record.
- A doctor only reaches a patient they have, or had, an appointment with (`assertCanAccessPatient`).
- Lab staff only reach orders sent to their own lab, and a collector only the home visits assigned to them (`src/server/labs.ts`).
- A partner API key is tied to one hospital and only has the scopes it was given.
- On Postgres, the database itself also keeps each lab and hospital to its own price list, staff, settings, code mappings, imports and API keys (row-level security, `docs/database.md`).

## Sign-in (T-023)

- Password sign-in. Five wrong tries lock the account for 15 minutes.
- Optional two-step sign-in with an authenticator app (TOTP, RFC 6238). Turning it off needs the password and a current code.
- Patients can sign in with a 6-digit code sent by SMS. The code lasts 5 minutes, works once, allows 5 tries, and at most 3 codes go out per 15 minutes. Only a hash is stored, and the SMS text is wiped from the outbox once sent. The endpoint answers the same way for unknown e-mails.
- Sessions last one 8-hour shift. "Sign out everywhere", and any 2FA change, end every session at once (server-side revocation through `sessionVersion`).

## Every route

| Route | Who |
|---|---|
| `/admin/ai` | admin |
| `/admin/analytics` | admin |
| `/admin/api-keys/[id]` | admin |
| `/admin/api-keys` | admin |
| `/admin/audit` | admin |
| `/admin/audit/verify` | admin |
| `/admin/mpi/duplicates` | admin |
| `/admin/mpi/merge` | admin |
| `/admin/mpi/not-duplicate` | admin |
| `/admin/payments/[id]/refund` | admin |
| `/admin/reports/monthly` | admin |
| `/admin/stats` | admin |
| `/admin/tenants/[id]` | admin |
| `/admin/tenants/[id]/staff` | admin |
| `/admin/tenants` | admin |
| `/admin/users/[id]` | admin |
| `/admin/users` | admin |
| `/admin/webhooks/[id]` | admin |
| `/admin/webhooks` | admin |
| `/appointments/[id]/reschedule` | doctor, patient |
| `/appointments/[id]` | doctor, patient |
| `/appointments` | doctor, patient |
| `/auth/login` | public |
| `/auth/logout` | public |
| `/auth/me` | any |
| `/auth/mfa` | public |
| `/auth/otp/request` | public |
| `/auth/otp/verify` | public |
| `/auth/register` | public |
| `/auth/sessions` | any |
| `/auth/totp/disable` | any |
| `/auth/totp/enable` | any |
| `/auth/totp/setup` | any |
| `/chat` | patient |
| `/clinic/appointments/[id]/check-in` | nurse, receptionist |
| `/clinic/appointments/[id]` | receptionist |
| `/clinic/appointments/[id]/vitals` | nurse |
| `/clinic/appointments` | receptionist |
| `/clinic/day` | nurse, receptionist |
| `/consultations/[appointmentId]/consent` | patient |
| `/consultations/[appointmentId]/end` | doctor |
| `/consultations/[appointmentId]/live-summary` | doctor |
| `/consultations/[appointmentId]` | doctor, patient |
| `/consultations/[appointmentId]/segments` | doctor, patient |
| `/consultations/[appointmentId]/start` | doctor |
| `/cron/outbox` | cron |
| `/doctor/brief/[appointmentId]` | doctor |
| `/doctor/overbooking` | doctor |
| `/doctor/patients/[id]/qa` | doctor |
| `/doctor/patients/[id]` | doctor |
| `/doctor/patients` | doctor |
| `/doctor/queue` | doctor |
| `/doctor/schedule` | doctor |
| `/doctor/time-off/[id]` | doctor |
| `/doctor/time-off` | doctor |
| `/doctors/[id]/slots` | any |
| `/doctors` | any |
| `/documents/[id]/analyze` | doctor |
| `/documents/[id]/extract` | doctor, patient |
| `/documents/[id]/file` | doctor, patient |
| `/documents/[id]/link` | doctor, patient |
| `/documents` | doctor, patient |
| `/fhir/Patient/[id]/everything` | doctor, patient |
| `/fhir/Patient/[id]` | doctor, patient |
| `/fhir/metadata` | public |
| `/files/[token]` | public |
| `/followups` | doctor, patient |
| `/health` | public |
| `/imaging-orders/[id]` | doctor |
| `/imaging-orders/check` | doctor |
| `/imaging-orders` | doctor, patient |
| `/import/analyze` | admin |
| `/import/batches/[id]/commit` | admin |
| `/import/batches/[id]/reconcile` | admin |
| `/import/batches/[id]/rollback` | admin |
| `/import/batches/[id]` | admin |
| `/import/batches` | admin |
| `/import/code-mappings` | admin |
| `/import/dicomweb` | admin |
| `/import/hospitals` | admin |
| `/import/preview` | admin |
| `/import/quarantine/[id]` | admin |
| `/import/quarantine` | admin |
| `/import/samples/[name]` | admin |
| `/intake` | patient |
| `/intake/structure` | patient |
| `/lab-orders/[id]/assign` | lab |
| `/lab-orders/[id]/book` | patient |
| `/lab-orders/[id]/cancel` | doctor, lab, patient |
| `/lab-orders/[id]/results` | lab |
| `/lab-orders/[id]` | doctor, lab, patient |
| `/lab-orders/[id]/status` | lab |
| `/lab-orders` | doctor, lab, patient |
| `/lab/settings` | lab |
| `/lab/staff` | lab |
| `/lab/tests/import` | lab |
| `/lab/tests` | lab |
| `/labs/[id]/home-slots` | lab, patient |
| `/labs` | doctor, patient |
| `/labs/test-codes` | doctor, patient |
| `/metrics` | metrics |
| `/mpi/lookup` | admin, doctor, receptionist |
| `/notifications/preferences` | any |
| `/notifications` | any |
| `/observations/[id]` | doctor |
| `/partner/hl7` | key:hl7:write |
| `/partner/webhooks/[id]` | key:webhooks:manage |
| `/partner/webhooks` | key:webhooks:manage |
| `/patient/consents` | patient |
| `/patient/history` | patient |
| `/patient/overview` | patient |
| `/patient/profile` | patient |
| `/patients/[id]/observations` | doctor, patient |
| `/payments/[id]/demo` | patient |
| `/payments/callback/fake` | public |
| `/payments/callback/fawry` | public |
| `/payments/callback/paymob` | public |
| `/payments` | admin, patient |
| `/prescriptions/[id]/cancel` | doctor |
| `/prescriptions/[id]` | doctor, patient |
| `/prescriptions/check` | doctor |
| `/prescriptions` | doctor, patient |
| `/reminders/[id]` | patient |
| `/reminders` | patient |
| `/rx/verify/[number]` | public |
| `/soap/[id]` | doctor |
| `/soap/generate` | doctor |
| `/soap` | doctor |
| `/triage` | patient |
| `/v1/auth/token` | public |
| `/v1/devices` | any |
| `/waitlist/[id]` | patient |
| `/waitlist` | patient |
