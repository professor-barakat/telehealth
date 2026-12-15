# AI services (T-133)

All AI calls go through `src/server/ai`. AI never diagnoses: every answer is a draft that a doctor reviews, with its confidence and sources.

## Pieces

| File | Job |
|---|---|
| `provider.ts` | Picks the provider. `AI_PROVIDER=anthropic` uses Claude (needs `ANTHROPIC_API_KEY`); `mock` is rule based and offline. Model from `AI_MODEL`. |
| `requests.ts` | The prompts and Zod output schemas for triage, intake and document extraction, kept apart so the eval harness uses exactly what production uses. |
| `prompts.ts` | Prompts for the other services. |
| `context.ts` | Builds the patient context sent to the model. Before any text leaves the platform, `provider.ts` removes phone numbers, national IDs and similar identifiers (`src/lib/redact.ts`). |
| `services.ts` | One function per feature (list below). Each call is saved in `AIOutput` with the provider, model, prompt fingerprint, time taken, how many identifiers were removed, guardrail findings, whether the fallback answered, and the doctor's review (who and when). |
| `mock.ts` | The offline answers, used in tests, evals, demos and when the model is down. |

## Services

| Function | Used for | Who sees it |
|---|---|---|
| `triageSymptoms` | Symptom check before booking. Emergency rules run first (`src/lib/triage-rules.ts`) and can only raise urgency, never lower it. | Patient |
| `structureIntake` | Turns the patient's own words into a structured intake | Doctor |
| `preVisitBrief` | Short brief before the visit | Doctor |
| `liveSummary` | Running summary during a video visit (needs the patient's consent to transcribe) | Doctor |
| `soapDraft` | SOAP note draft with ICD-10 suggestions | Doctor, who edits and signs |
| `extractDocument` | Lab values from an uploaded report, mapped to LOINC | Doctor reviews before saving |
| `patientSummary` | Plain-language visit summary | Patient, after the doctor signs |
| `patientChat` | Questions about the patient's own record, with citations | Patient |
| `recordQA` | Questions about a patient's record | Doctor |
| `analyzeImage` | Description of an uploaded image, never a reading | Doctor |

## Safety

- **Guardrails** (`src/lib/ai-guardrails.ts`): flags answers to patients that state a diagnosis or tell them to start, stop or change a medicine, in Arabic or English, citations to sources that don't exist, and emergency answers that don't point to the ER or 123.
- **Circuit breaker** (`src/lib/circuit-breaker.ts`): after repeated failures the model is skipped for a while and the mock answers instead, marked as such.
- **Evals** (`docs/ai-evals.md`): golden sets in CI. A prompt change that drops a safety mark fails the build.
- **Turning AI off**: set `AI_PROVIDER=mock`. Every screen still works.

## Changing a prompt

1. Edit it in `requests.ts` or `prompts.ts`.
2. Run `npm run eval`. With `AI_PROVIDER=anthropic` and a key it scores the real model (costs API credit).
3. The prompt fingerprint in `AIOutput` changes by itself, so logs show which version answered.

## Cost: prompt caching (T-099)

Each call is built by `buildCachedRequest` in `src/server/ai/provider.ts`:

1. The system prompt (fixed per service, no patient data) is cached.
2. The patient record goes in `context` and is cached too, so a doctor's second question about the same record, a patient's next chat message or the SOAP draft after the pre-visit brief reads it from the cache at about a tenth of the input price.
3. The part that changes (the question, the transcript, the new message) comes last and is not cached.

The cache lasts about 5 minutes. Anything that changes the system text or the record text, even a timestamp, starts a new cache, so keep timestamps out of both. Short system prompts (under the model's minimum cacheable length) are not cached; that is expected.

Tokens are counted in `/api/metrics` as `telehealth_ai_tokens_total{service, kind}` with kinds `input`, `output`, `cacheRead` and `cacheWrite`. A healthy setup shows `cacheRead` growing for `record_qa` and `patient_chat`.
