# Architecture decision records

| # | Decision | Status |
|---|---|---|
| 001 | One Next.js app (modular monolith) for portals and API | Accepted |
| 002 | AI drafts only; rules run before the model for emergencies | Accepted |
| 003 | Sessions held on the server and revoked by version, not refresh tokens | Accepted |
| 004 | Outbox table for notifications and webhooks, not a queue server | Accepted |
| 005 | Hash-chained audit log in the main database | Accepted |
| 006 | Labs with home visits instead of pharmacies | Accepted (Omar, Dec 13) |
| 007 | SQLite for development, Postgres 16 for staging and production | Accepted |

## 001 One app

**Context:** seven people, twelve weeks. **Decision:** one Next.js app; modules are folders under `src/server`. **Why:** one deploy, one set of tests, no network calls between parts. **Cost:** modules can reach into each other; the boundary lint in `eslint.config.mjs` (T-006) now stops that.

## 002 AI drafts only

**Decision:** nothing the model says reaches a patient as advice without a doctor, except triage, where fixed rules (`src/lib/triage-rules.ts`) decide emergencies before the model is asked and the model can only raise urgency. **Why:** the client asked that AI never diagnose, and a missed emergency is the worst failure.

## 003 Server sessions

**Decision:** a signed session token plus a `sessionVersion` on the user, checked on each request. Signing out everywhere, turning 2FA on or off, and merging duplicate patients bump the version. **Why:** the same safety as short access tokens with refresh tokens, with less code and instant revocation. The plan asked for refresh tokens (T-023); this replaces them.

## 004 Outbox

**Decision:** events are written to an `OutboxEvent` row in the same transaction as the change, and a cron route delivers them with retries. **Why:** no Redis or queue server is needed until scale demands it; nothing is lost when a provider is down.

## 005 Audit chain

**Decision:** each audit row stores the hash of the one before; `/api/admin/audit/verify` walks the chain. **Why:** shows tampering without a separate ledger service.

## 006 Labs, not pharmacies

**Decision:** Omar dropped the pharmacy tasks (T-072, T-088, T-100, T-107, T-111, T-119) and asked for labs with a home-visit option (`docs/labs.md`).

## 007 Postgres

**Decision:** both, chosen by `DATABASE_URL`. SQLite keeps development at zero setup; Postgres 16 runs staging and production, with SQL migrations and its own CI job running the full test suite (`docs/database.md`). Row-level security per hospital (T-031) comes next.
