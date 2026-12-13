# Request limits (T-076)

Every API call passes the limits in `src/lib/rate-limit.ts` before any route runs (`src/proxy.ts`). Over the limit, the answer is `429 Too Many Requests` with a `Retry-After` header in seconds. Every limited answer carries `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Policy`.

| Policy | Routes | Limit | Counted per |
|---|---|---|---|
| `sign-in` | login, register, 2FA, SMS code request and check, mobile token | 10 a minute | IP address |
| `ai` | triage, chat, intake structuring, SOAP draft, pre-visit brief, live summary, document extraction and analysis, record questions | 30 a minute | signed-in user (IP address if not signed in) |
| `public-check` | prescription check page, signed file links | 60 a minute | IP address |
| `api` | everything else under `/api` | 600 a minute | signed-in user (IP address if not signed in) |

The sign-in limit works next to the account lockout (5 wrong passwords lock the account for 15 minutes): the lockout protects one account from many addresses, and the limit protects many accounts from one address.

Set `RATE_LIMIT=off` to turn the limits off, for example for a load test.

## What this doesn't cover

- **Several app servers:** the counters live in each server's memory, so with N servers a caller gets up to N times the limit. Put the same limits in the gateway or load balancer (Nginx `limit_req`, Cloudflare rate limiting rules or an API gateway), or move the counters to Redis.
- **IP addresses:** the caller's address is read from `X-Forwarded-For`. That is only safe behind a proxy that sets it. Without one, a caller can send any address, so the sign-in limit must also run at the proxy.
- **WAF and CDN:** a web application firewall and a CDN in front of the app need the production server and domain. They are part of the deployment tasks.

The dynamic scan in CI (`npm run security:dast`) checks that repeated sign-in attempts get 429.
