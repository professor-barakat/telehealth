# Labs and home sample visits

Pharmacy work was dropped from this build at Omar's request. Labs take its place: a doctor orders tests, the patient picks a lab and either goes there or books a home visit, and the result comes back into the patient's record.

## Who does what

| Person | Where | What they do |
|---|---|---|
| Doctor | `/doctor/labs` | Orders tests for a patient after a visit; sees results with flags |
| Patient | `/patient/labs` | Picks a lab, chooses **at the lab** or **home visit**, books a slot, pays, sees results |
| Lab desk | `/lab/dashboard` | Takes the order, assigns a collector for home visits, enters results |
| Lab collector | `/lab/dashboard` | Sees their home visits, marks "on the way" and "sample collected" |
| Lab admin | `/lab/settings` | Tests and prices, home-visit fee and area, staff |

Demo: `lab.desk@nilelab.demo` (desk) and `collector@nilelab.demo` (home visits), password `Demo@1234`.

## Order flow

```
requested → booked → sample_collected → processing → resulted          (at the lab)
requested → booked → collector_assigned → on_the_way → sample_collected → processing → resulted   (home visit)
```

- The rules live in `src/lib/labs.ts` (`canTransition`), so the API, the pages and the tests use the same ones.
- A patient can cancel alone until the collector leaves (`patientCanCancel`). After that only the lab can.
- A home visit is offered only when the lab does home visits and every test on the order can be collected at home (`homeEligible`).
- The total is the tests plus the lab's home-visit fee (`orderTotal`).
- Results are flagged against the lab's reference range: low, high, or critical when 30% past a limit. Critical results notify the ordering doctor.
- Results are stored as observations with LOINC codes, so they show in the record, the FHIR export (`/api/fhir/Patient/{id}/everything`) and the vitals and labs charts.

## Main routes

See `docs/openapi.json` for all of them. The main ones are `/api/lab-orders` (create, list), `/api/lab-orders/{id}/book`, `/assign`, `/status`, `/results`, `/cancel`, `/api/labs` and `/api/labs/{id}/home-slots`.

Tests: `tests/unit/labs.test.ts` (rules) and `tests/integration/labs.test.ts` (the whole order, at the lab and at home).

## Imaging orders (T-087)

The treating doctor orders imaging from the patient page (modality, body part, clinical question, urgency, contrast for CT or MR).
Before the order is placed, `POST /api/imaging-orders/check` shows warnings worked out from the record by `imagingSafety` in `src/lib/imaging.ts`:

| Warning | Level |
|---|---|
| Contrast with a recorded contrast or iodine allergy | high |
| Contrast with eGFR under 30 (from a creatinine in the last 6 months) | high |
| CT contrast with eGFR 30 to 44 | caution |
| Contrast with no recent creatinine, and age 65+, kidney disease or diabetes | caution |
| Metformin with CT contrast and eGFR under 45 or unknown | caution |
| MRI with a recorded pacemaker, defibrillator or cochlear implant | high |
| X-ray, CT, mammogram or nuclear scan in a recorded pregnancy | high |
| The same in a woman aged 12 to 50 | info: confirm not pregnant |

Warnings inform; they never block. They are saved on the order and shown only to doctors. The patient sees plain preparation notes in Arabic on the labs page.
When the study arrives (DICOM import or upload), the doctor links it to the order: the order becomes `reported` if the study has a report, otherwise `done`. Only a study of the same patient can be linked, and one study links to one order.
