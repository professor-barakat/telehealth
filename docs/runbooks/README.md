# Runbooks (T-141)

What to do when something goes wrong in production. Each runbook starts with how you notice, then
what to check first, then the fix, then how to confirm it worked. They were written from the code; the
team should walk through each one on staging before the pilot and correct anything that differs there.

| Runbook | When |
|---|---|
| [app.md](app.md) | The site is down or slow, the database is unreachable, a deploy or migration went wrong |
| [outbox.md](outbox.md) | SMS, e-mail or partner webhooks stop going out |
| [payments.md](payments.md) | Payments stay unpaid, or a callback is refused |
| [ai.md](ai.md) | The AI is down, slow, too costly, or gives an unsafe answer |
| [security.md](security.md) | A leaked secret, a suspicious sign-in pattern, or a data request |

## How bad is it?

| Level | Means | Example | Respond |
|---|---|---|---|
| 1 | Patients can't get care, or data is at risk | Site down, database lost, records visible to the wrong person, a leaked key | At once, any hour. Tell the clinical lead. |
| 2 | A main feature is broken for many people | Booking fails, video won't connect, no SMS reminders | Within an hour in the day, by the next morning at night |
| 3 | Something is wrong but there is a way around it | AI on its fallback, one report broken | Next working day |

During an incident, one person leads and writes down what happened and when. Afterwards, write a
short note: what happened, how long, who was affected, what fixed it, and what stops it happening again.

## Where to look

- **Health:** `GET /api/health` (200 or 503, `docs/observability.md`).
- **Logs:** one JSON line per request with a `requestId`. A user who sees an error can read the id
  from the error, and that finds the exact lines.
- **Metrics:** `/api/metrics` with `METRICS_TOKEN` (requests, errors, AI calls, outbox backlog).
- **Audit log:** `/admin/audit`, for who did what. It is hash-chained, so changes to it show.
- **AI monitor:** `/admin/ai-monitor`.

## Still for the team to set

- Who is on call each week, and the phone number alerts go to. Alert routing needs the production
  servers (T-126) and is part of the maintenance plan (T-185).
- The hosting provider's own steps for restarting servers and restoring the database from a backup
  (T-075). The runbooks below say *when* to do these, not the provider's buttons.
