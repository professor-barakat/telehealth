# Tests (T-186 handover)

Everything runs with no server and no API keys.

| Command | What it checks | Time |
|---|---|---|
| `npm test` | Unit and integration tests (Vitest) | about 35 s |
| `npm run test:coverage` | The same, with a coverage report in `coverage/` | about 45 s |
| `npm run eval` | AI golden sets against their marks (`docs/ai-evals.md`) | about 5 s with the mock |
| `npm run typecheck` | TypeScript | about 20 s |
| `npm run lint` | ESLint | about 30 s |
| `npm run security:scan` | Code and secret patterns (`docs/security-testing.md`) | seconds |
| `npm run security:audit` | Known-vulnerable packages, with a dated allowlist | seconds |
| `npm run security:dast -- http://localhost:3000` | Calls every route on a running app and checks access, headers and request limits | about 30 s |

CI (`.github/workflows/ci.yml`) runs all of these on every push: job **check** (typecheck, lint, tests, evals, build) and job **security** (scans, audit, then the dynamic scan against a built app).

## How the tests are built

- `tests/unit/` tests pure code: rules, parsers, crypto, formatting. No database.
- `tests/integration/` calls the real route handlers against a real SQLite database. `tests/support/global-setup.ts` builds `prisma/test.db` from the schema and the demo seed before each run, so tests start from known data.
- `tests/support/factory.ts` makes users, doctors, appointments and sessions; `cookie-jar.ts` signs requests in as a given user.
- Route handlers call Next's `connection()`. Tests that call them mock it, as in `tests/unit/storage.test.ts`.
- The AI runs on the mock provider (`AI_PROVIDER=mock`), so answers are the same every run.
- Logs are silent under test (`NODE_ENV=test`).

## Sync tests that guard the docs

- `tests/unit/rbac.test.ts`: every route is in the access table, and only listed routes are public.
- `tests/unit/openapi.test.ts`: `docs/openapi.json` matches the code. Run `npm run openapi` after changing a route.
- `tests/unit/i18n.test.ts`: Arabic and English messages have the same keys.

## Not covered yet

- Browser tests (Playwright) for login, booking and video (T-043, T-059, T-091). Flows are covered at the API level by the integration tests.
- Load tests (k6, T-058, T-109) need a staging server.
- Postgres: tests run on SQLite until the move in T-005.
