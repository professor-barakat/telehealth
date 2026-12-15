# Logs and metrics (T-027)

## Logs

Every API request writes one JSON line: time, level, `requestId`, route (with ids folded to `:id`), method, status, time taken in ms, and the user once they are signed in. Errors add the message and the top of the stack. Lines go to stdout (errors and warnings to stderr), so any collector can read them: Loki with Grafana, CloudWatch, or ELK.

- National IDs, phone numbers, e-mail addresses and record numbers are masked before a line is written (`src/lib/redact.ts`). Never log a request body.
- `LOG_LEVEL` = `debug`, `info` (default), `warn`, `error` or `silent` (the default in tests).
- Each answer carries an `x-request-id` header, and a 500 answer puts the same id in its body. A support person can ask a user for it and find the exact log lines. A caller (the phone app, a partner) can send its own `x-request-id` to tie both sides together.

## Metrics

`GET /api/metrics` serves Prometheus text when `METRICS_TOKEN` is set (16 characters or more) and the scraper sends it as a Bearer token. Without the variable the route answers 403.

| Metric | What it shows |
|---|---|
| `telehealth_http_requests_total{route,method,status}` | Requests and errors per route |
| `telehealth_http_request_duration_seconds{route,method}` | Response time per route (histogram) |
| `telehealth_ai_calls_total{service,provider,outcome}` | AI calls, and how many fell back to the rules or failed |
| `telehealth_ai_call_duration_seconds{service,provider}` | AI response time |
| `telehealth_outbox_messages{status}` | Outside messages (webhooks, SMS, e-mail) waiting, sent or dead |
| `telehealth_outbox_oldest_pending_seconds` | How long the oldest waiting message has waited |

Suggested alerts once Prometheus runs:

- 5xx answers above 1% of requests for 5 minutes.
- p95 response time on `/api/appointments` above 1 second.
- Any `outcome="fallback"` or `outcome="failed"` AI calls for 10 minutes (the outside model is down or slow).
- `telehealth_outbox_oldest_pending_seconds` above 900 (the outbox worker has stopped), or `telehealth_outbox_messages{status="dead"}` going up.
- `GET /api/health` answering anything but 200 (checked by the uptime monitor every minute).

## Health check

`GET /api/health` needs no sign-in and says only whether the database answers: `200 {"status":"ok"}` or `503 {"status":"down"}`. Point the load balancer and the uptime monitor at it. What to do when it fails is in `docs/runbooks/`.

Counters live in each server's memory and reset on restart, which Prometheus handles.

## Not done here

Tracing across services (OpenTelemetry), the Prometheus and Grafana servers, and the alert routing to the on-call phone need the production servers. They are part of the deployment tasks.
