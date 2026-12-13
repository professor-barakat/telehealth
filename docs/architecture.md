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
