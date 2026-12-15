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
| `npm run e2e` | Browser tests (Playwright, Chromium): sign-in, booking, the video visit | about 20 s, after `npm run setup` and `npm run build` |
| `npm run security:dast -- http://localhost:3000` | Calls every route on a running app and checks access, headers and request limits | about 30 s |

CI (`.github/workflows/ci.yml`) runs all of these on every push: job **check** (typecheck, lint, tests, evals, build), job **security** (scans, audit, then the dynamic scan against a built app), job **postgres** (the tests on PostgreSQL 16) and job **e2e** (the browser tests).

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

## Browser tests (T-043, T-059)

`tests/e2e/` drives Chromium through the built app with the demo data (`playwright.config.ts` starts `next start` on port 3100):

- `login.spec.ts`: each portal's sign-in lands on its dashboard, a patient can't open the doctor portal, a wrong password shows an error, and the page switches to Arabic right to left.
- `booking-and-video.spec.ts`: a signed-out patient is sent to sign-in and back, books a free slot tomorrow in the page, joins the video room with a fake camera, has transcription on, and the doctor then sees the patient's line on their screen.

The tests change the database (they book a slot), so run them on a fresh one: `DATABASE_URL=file:./prisma/e2e.db npm run setup`, then build and run with the same `DATABASE_URL` and `FIELD_ENCRYPTION_KEYS`. On a failure in CI, the screenshots and trace are attached to the run as `playwright-report`.

## Not covered yet

- Browser tests for writing a prescription, lab orders and the admin screens. These flows are covered at the API level by the integration tests.
- Two-way video through Jitsi: the tests use the local camera preview, since no Jitsi server is set up.
