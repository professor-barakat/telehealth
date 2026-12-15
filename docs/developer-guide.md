# Developer guide (T-182)

How to make a change in this codebase without breaking the rules that the tests and CI check. Read `docs/architecture.md` first for the big picture; this page is the day-to-day part.

## First run

```bash
npm install          # also generates the Prisma client
npm run setup        # creates prisma/dev.db and loads the demo data
npm run dev          # http://localhost:3000
```

Demo accounts are in the README. No API keys are needed: the AI runs on the offline mock unless `AI_PROVIDER=anthropic` is set (`docs/ai-services.md`). To work on PostgreSQL instead of SQLite, see `docs/database.md`.

## Where things go

| Folder | What goes there | Rule |
|---|---|---|
| `src/app/api/**/route.ts` | Route handlers | Thin: check access, parse the body, call a module, return `ok(...)`. Route files export only `GET`, `POST`, `PUT`, `PATCH`, `DELETE` and Next's route options. |
| `src/app/api/**/schema.ts` | The Zod schemas for that route's bodies, as `export const bodies = { POST: … }` | Imports only `zod` and `src/lib`. `scripts/openapi.ts` reads it. |
| `src/server/` | Modules: auth, scheduling, labs, payments, AI, outbox … | Starts with `import "server-only"`. All database access lives here. |
| `src/lib/` | Pure rules shared by pages, server and tests | No `@/server`, `@/app` or `@/components` imports. |
| `src/components/`, pages in `src/app/**/*.tsx` | UI | Talk to the server only through `src/lib/api` (`api()`, `useApi()`). |
| `prisma/schema.prisma` | The data model | The only schema file to edit by hand. |
| `tests/unit`, `tests/integration` | Tests | See `docs/testing.md`. |

`eslint.config.mjs` enforces the import rules, so a wrong import fails `npm run lint`.

## Patterns to reuse

- **Errors**: wrap handlers in `handle()` and throw `ApiError(status, message)`; Zod errors become a 400 by themselves (`src/server/http.ts`).
- **Who is calling**: `requireUser("doctor")`, `requirePatient()`, `requireLabStaff()`, `requireApiKey(req, "scope")` (`src/server/auth.ts`, `labs.ts`, `partners.ts`). Patient data also goes through `assertCanAccessPatient` in `auth.ts`.
- **Data of one lab or hospital**: read and write it inside `withTenant(tenantId, (tx) => …)` (`src/server/tenant-db.ts`). On Postgres this turns on row-level security for the 8 tenant tables (`docs/database.md`).
- **Audit**: every change to clinical or admin data calls `audit(userId, action, resource, id, details, clientIp(req))` (`src/server/audit.ts`). Entries are chained; do not write to `AuditLog` any other way.
- **Sensitive fields** are encrypted by the Prisma extension in `src/lib/field-crypto.ts`. Raw SQL (`$queryRaw`) is passed through untouched, so do not put encrypted columns in raw queries.
- **Messages to people** (SMS, e-mail, push, webhooks) go through the outbox (`src/server/outbox.ts`), never sent straight from a route.
- **AI** goes through `src/server/ai/services.ts` only. It adds the guardrails, the record of each call and the fallback to the mock (`docs/ai-services.md`). A new AI feature also gets a golden set (`docs/ai-evals.md`) and a model card (`docs/model-cards.md`).
- **Text on screen** comes from `t("key")`, from `useI18n()` in `src/components/shared/i18n.tsx`. Add each key to both `src/lib/i18n/en.ts` and `ar.ts`; the i18n test fails otherwise. Use logical CSS (`ms-`, `pe-`, `start-`) so Arabic lays out right to left (`docs/i18n.md`).
- **UI parts**: use the components in `src/components/ui.tsx` and the rules in `docs/design-system.md`. Every input needs a label, every icon-only button an `aria-label` (`docs/accessibility.md`).

## Adding an API route

1. Write `route.ts` and, if it takes a body, `schema.ts` beside it.
2. Add the route and who may call it to `ROUTE_ACCESS` in `src/lib/rbac.ts` and to the table in `docs/rbac.md`. `tests/unit/rbac.test.ts` fails until the code and the table agree. A public route also has to be added to the test's own list on purpose.
3. Run `npm run openapi` to update `docs/openapi.json`; `tests/unit/openapi.test.ts` checks it.
4. Write an integration test that calls the handler as the right user and as a wrong one.

## Changing the data model

1. Edit `prisma/schema.prisma`, then `npx prisma db push` for your SQLite database.
2. Run `npm run db:pg-schema` and make a Postgres migration as `docs/database.md` describes. Read the SQL before committing.
3. A new table that belongs to one lab or hospital also needs a row-level security policy in that migration, like `20261215010000_tenant_rls`.

## Before you push

```bash
npm run typecheck && npm run lint && npm test && npm run eval && npm run security:scan && npm run build
```

CI runs the same, plus the dependency audit, the dynamic scan, the whole test suite on Postgres and the browser tests (`npm run e2e`, see `docs/testing.md`). Lint has warnings today but must have no errors.

## Running it in production

Health check, metrics and alerts: `docs/observability.md`. What to do when something breaks: `docs/runbooks/`. Moving a hospital's existing records in: `docs/migration-playbook.md`.
