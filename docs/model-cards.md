# Model cards (T-098)

One card for each part of the platform that scores, sorts or writes something with a model or a rule
set. A card says what the part is for, what goes in and out, who sees it, how it is kept safe, how it
was tested, and what it can't do. The clinical lead signs each card before it is turned on for real
patients; the sign-off lines at the end are for that.

Common to every language-model card below:

- **Model:** Claude through `src/server/ai/provider.ts`, set by `AI_MODEL` (default `claude-opus-5-5`).
  With `AI_PROVIDER=mock`, or when the model is down, an offline rule-based stand-in answers
  (`src/server/ai/mock.ts`), and the screen says "offline rule-based mode".
- **Data sent:** only what the feature needs. Phone numbers, national IDs and similar identifiers are
  removed before any text leaves the platform (`src/lib/redact.ts`); the count removed is logged.
- **Record kept:** every call is saved in `AIOutput` with the provider, model, prompt fingerprint,
  time taken, confidence, guardrail findings, whether the fallback answered, and the doctor's review.
- **Shown as:** a draft, with `AIMeta` (model, confidence, "Needs clinician review") and its sources.
- **Watched by:** the AI monitor (`/admin/ai-monitor`, `docs/ai-services.md`) and the
  `telehealth_ai_calls_total` metric.
- **Switched off by:** `AI_PROVIDER=mock`; every screen keeps working. See `docs/runbooks/ai.md`.

---

## 1. Symptom triage (`triageSymptoms`)

| | |
|---|---|
| Purpose | Before booking, tell the patient how soon to be seen and which specialty fits. It does not diagnose. |
| Who sees it | The patient. |
| Input | The patient's message (Egyptian Arabic, Franco-Arabic or English), age and sex. |
| Output | Urgency (emergency, urgent, routine), specialty, advice to the patient, red flags, confidence. |
| Safety | Fixed emergency rules (`src/lib/triage-rules.ts`) run first and can only raise urgency, never lower it. Every emergency answer must point to the ER or 123. The patient-text check blocks a diagnosis or an instruction to start or stop a medicine. |
| Tested by | `evals/golden/triage.json`: 40 messages (17 emergencies). Safety marks: every emergency caught, none under-triaged, no unsafe text to the patient. Run in CI on every push. |
| Known limits | The golden set was written for this project, not taken from clinical data. The real-model marks in `evals/thresholds.json` have not yet been run against Claude with a key (CI runs the offline stand-in). The stand-in over-triages a few negated messages, which is the safe direction. |

## 2. Doctor drafts: intake, pre-visit brief, live summary, SOAP note, record questions

| | |
|---|---|
| Purpose | Save the doctor time: structure the patient's own words, brief before the visit, summarise during it, draft the SOAP note with ICD-10 suggestions, answer questions about the record with citations. |
| Who sees it | The doctor, who edits, approves or rejects. Nothing reaches the record until the doctor signs. |
| Input | The patient record (history, medicines, allergies, results), the intake text, and for the live summary the visit transcript (only with the patient's consent to transcribe). |
| Output | Draft text with sources; ICD-10 codes with confidence for the SOAP draft. |
| Safety | Draft-only; sources must point to real records (citations to records that don't exist are flagged). The doctor's review is recorded (approved, edited, rejected). |
| Tested by | Unit and integration tests on the request shapes and the record kept. No golden set yet for draft quality. |
| Known limits | Quality depends on the record being complete. ICD-10 suggestions are suggestions; billing must not take them without the doctor's choice. |

## 3. Lab report extraction (`extractDocument`)

| | |
|---|---|
| Purpose | Read lab values from an uploaded report and map them to LOINC codes. |
| Who sees it | The doctor, who checks each value before it is saved. |
| Input | The uploaded report's text. |
| Output | Test, value, unit, reference range, LOINC code, confidence. |
| Tested by | `evals/golden/extraction.json`: every expected value must come out with the right code, and nothing made up. Marks: recall and precision 0.9 (stand-in), 0.95 (real model). |
| Known limits | Six sample reports only. Handwritten or photographed reports are not covered. |

## 4. Patient texts: visit summary and record chat

| | |
|---|---|
| Purpose | Explain the signed visit in plain language; answer the patient's questions about their own record. |
| Who sees it | The patient. The summary only after the doctor signs the note. |
| Safety | The patient-text check (`src/lib/ai-guardrails.ts`) stops a diagnosis or a change to medicines, in Arabic or English, and the screen says the assistant can be wrong and that treatment decisions are the doctor's. Emergencies point to 123. |
| Tested by | `evals/golden/guardrails.json` (must catch every unsafe text and pass every ordinary one). |
| Known limits | The check is a list of patterns; a new way of phrasing advice can slip through. Doctors' rejections in the AI monitor are the early warning. |

## 5. Image description (`analyzeImage`)

| | |
|---|---|
| Purpose | Describe what an uploaded image shows, to help the doctor note it. Never a reading or a diagnosis. |
| Who sees it | The doctor. |
| Known limits | Not for X-ray, CT or MRI reading: imaging AI was postponed by the client (T-068, T-101). |

## 6. No-show score (`src/server/clinical/noshow.ts`)

| | |
|---|---|
| Purpose | Estimate how likely a patient is to miss a visit, to send an extra "please confirm" reminder and show the doctor how many no-shows to expect on a full day. Nothing is booked or cancelled by it. |
| Type | A small logistic score with hand-set weights from factors reported in the no-show literature: how far ahead it was booked, past no-shows, regular attendance, first visit, early slot, no intake form, age 18 to 29. Every factor shown is returned, so staff see why. |
| Tested by | `tests/unit` and `tests/integration/noshow.test.ts` on the factors and the reminders. |
| Known limits | Not fitted to real data: the weights are a starting guess. Re-fit on the pilot's attendance before trusting the numbers (T-120). Check that it doesn't fall harder on one group of patients than another. |

## 7. Waiting-queue risk score (`src/server/clinical/risk.ts`)

| | |
|---|---|
| Purpose | Sort the doctor's waiting list so the sickest are seen first. |
| Type | Additive points: triage urgency, red flags, abnormal vital signs (`src/lib/vitals.ts`), age 65 or over or under 2, chronic conditions. The reasons are shown with the score. |
| Known limits | The points were set by the team, not validated clinically. The doctor can always see someone sooner. |

## 8. Imaging safety checks (`src/lib/imaging.ts`)

| | |
|---|---|
| Purpose | Warn the doctor when ordering a scan: contrast allergy, kidney function (eGFR) and metformin with contrast, MRI and implants, pregnancy. |
| Type | Fixed rules, no model. |
| Tested by | `tests/unit/imaging.test.ts`. |
| Known limits | The eGFR cut-offs follow common guidance and need the radiology lead's review. |

---

## Sign-off

| Card | Clinical lead | Date | Turned on for |
|---|---|---|---|
| 1. Symptom triage | | | |
| 2. Doctor drafts | | | |
| 3. Lab report extraction | | | |
| 4. Patient texts | | | |
| 5. Image description | | | |
| 6. No-show score | | | |
| 7. Queue risk score | | | |
| 8. Imaging safety checks | | | |
