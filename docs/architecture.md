# Architecture (T-014)

One Next.js app holds the web portals and the API, with one database. Modules are folders, not services.

```
Browser / mobile app
   │  HTTPS, session cookie or Bearer token
   ▼
src/proxy.ts            request limits, /api/v1 rewrite, security headers
   ▼
src/app/api/**/route.ts  thin handlers: check access, validate with Zod, call a module
   ▼
src/server/*            modules: auth, scheduling, consultation, labs, erx, payments, migration, fhir, mpi, outbox, notify, ai …
src/lib/*               pure rules shared with pages and tests (triage, drug safety, labs, crypto, i18n …)
   ▼
Prisma → SQLite (dev, tests) · Postgres planned (T-005)
Object storage: local folder or S3-compatible bucket
Outbox → notifications (SMS, e-mail, push), partner webhooks
```

Decisions are recorded in `docs/adr/`.

## Module boundaries (T-006)

Request body schemas sit in a `schema.ts` beside each route (T-137, `docs/api.md`); they import only `zod` and `src/lib`.


`eslint.config.mjs` turns these into lint errors, so CI stops a change that breaks them:

| Code | May not import | Why |
|---|---|---|
| `src/lib/**` | `@/server`, `@/app`, `@/components` | Shared code that runs in the browser and on the server. |
| `src/components/**` | `@/server`, the Prisma client (types are fine) | UI talks to the server only through `src/lib/api`. |
| Pages in `src/app/**/*.tsx` | `@/server`, the Prisma client | Pages call the API. Server-rendered pages are listed in the rule's ignore list (today only `src/app/rx`). |
| `src/app/api/**` | `@/components`, AI internals | Route handlers stay thin and use modules. |
| `src/server/**` | `@/app`, `@/components`, AI internals | Modules don't depend on routes or UI. |
| `src/server/clinical/**` | anything in `src/server` or the database | Clinical rules stay pure functions that are easy to test. |

The AI module's public entry is `@/server/ai/services`. `provider` and `prompts` may be read for status (the admin AI page); `mock`, `requests` and `context` are internal.
