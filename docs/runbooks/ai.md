# AI runbook (T-135)

How to run the AI features day to day and what to do when they misbehave. The features and their
limits are in `docs/model-cards.md`; how they are built is in `docs/ai-services.md`.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `AI_PROVIDER` | `anthropic` when a key is set, else `mock` | `mock` switches every AI feature to the offline rules. The kill switch. |
| `AI_MODEL` | `claude-opus-5-5` | Which Claude model answers |
| `ANTHROPIC_API_KEY` | | The provider key |
| `AI_FALLBACK` | `on` | When the model fails, answer with the offline rules and say so. `off` shows the error instead. |
| `AI_CIRCUIT_FAILURES` | `3` | Failures in a row before the model is skipped for a while |
| `AI_CIRCUIT_COOLDOWN_MS` | `120000` | How long it is skipped (2 minutes) |

Each is an environment setting: change it in the secret store and restart the app.

## Turn the AI off now

When an AI answer may have harmed or misled someone, or the clinical lead asks:

1. Set `AI_PROVIDER=mock` and restart. Every screen keeps working, and AI drafts are marked
   "offline rule-based mode". Emergency triage rules keep running; they don't depend on the model.
2. Tell the clinical lead and the doctors.
3. Find the answer in `AIOutput` (the AI monitor shows the service and time; the patient's record shows
   the draft). Keep it. Note the prompt fingerprint and model.
4. Turn it back on only after the cause is understood and a case for it is in the golden sets.

## The model is down or slow

You'll see `telehealth_ai_calls_total{outcome="fallback"}` or `outcome="failed"` going up, and the AI
monitor shows fallback answers.

1. Check the provider's status page.
2. Nothing else is needed while the fallback answers. Patients and doctors keep working; the drafts
   say they came from the offline rules.
3. If it lasts more than an hour, tell the doctors that AI drafts are limited today.

## Doctors reject many drafts

In the AI monitor, a service whose rejected or edited share jumps, or whose confidence drops:

1. Look at which prompt version (fingerprint) is answering. A change of prompt or model is the usual cause.
2. Read a few rejected drafts with the doctor who rejected them.
3. Roll back the prompt (below) or the model (`AI_MODEL` to the previous value) and compare.

## Change a prompt, or the model

1. Edit the prompt in `src/server/ai/requests.ts` or `prompts.ts`, or change `AI_MODEL`.
2. Run `AI_PROVIDER=anthropic ANTHROPIC_API_KEY=… npm run eval` against the real model. It must pass
   every safety mark in `evals/thresholds.json`. This uses API credit; no patient data is sent.
3. Keep the report (`evals/results/latest.md`) with the change.
4. Deploy. The prompt fingerprint in `AIOutput` changes by itself, so the monitor shows old and new
   side by side.
5. Watch the monitor for a week.

To roll back a prompt, deploy the previous version of the file; there is no separate prompt store.

## Cost

Tokens are counted in `telehealth_ai_tokens_total` by service and kind. `cacheRead` should grow for
record questions and patient chat (prompt caching, `docs/ai-services.md`). If cost jumps:

1. Find the service with the jump.
2. Check that cache reads are still happening. A timestamp or other changing text added to a system
   prompt or the patient record breaks the cache.
3. As a stopgap, `AI_PROVIDER=mock` stops all spending at once.

## Key leaked

Create a new key in the provider console, set `ANTHROPIC_API_KEY`, restart, delete the old key.
Calls in between fall back to the offline rules. See `docs/security-keys.md`.
