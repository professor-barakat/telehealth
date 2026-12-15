# TeleHealth Platform — Phase 2

AI-assisted telehealth platform (patient / doctor / admin portals). Next.js 16 + React 19 + Prisma 7 (SQLite for dev) + Claude API.
AI never diagnoses: every AI output is a draft with confidence and sources until a doctor reviews and signs it.

## Run it locally (5 minutes)

Requirements: Node.js 20+.

```bash
npm install
cp .env.example .env          # Windows: copy .env.example .env
# put any long random string in SESSION_SECRET inside .env:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm run setup                 # creates the SQLite DB and loads demo data
npm run dev                   # open http://localhost:3000
```

After pulling a version that changed `prisma/schema.prisma`, the demo database has to be built again: delete `prisma/dev.db` and run `npm run setup`. (It holds demo data only. If you get "column does not exist", this is why.)

Mobile app developers: see `docs/mobile-api.md`.

## Demo accounts (password for all: `Demo@1234`)

| Role | Email |
|---|---|
| Patient | ahmed.hassan@email.com (penicillin allergy, high BP) |
| Patient | fatma.ali@email.com (on warfarin) |
| Patient | omar.khaled@email.com (74y, diabetes + CKD, urgent triage) |
| Patient | mona.ibrahim@email.com (past no-show) |
| Doctor | dr.sarah@hospital.com |
| Admin | admin@hospital.com |
| Nurse | nurse.nadia@hospital.com (works for Dr. Sarah and Dr. Karim) |
| Reception | reception@hospital.com (same doctors) |
| Lab desk | lab.desk@nilelab.demo |
| Lab collector | collector@nilelab.demo (home visits) |

The login page also has one-click demo buttons.

## Tests and checks

```bash
npm test              # unit and integration tests
npm run eval          # AI golden sets
npm run typecheck && npm run lint
```

CI runs these plus security scans on every push. Details in `docs/testing.md`.

## Where things are

| Doc | About |
|---|---|
| `docs/plan-status.md` | Every plan task: Done, Partly, Not done, Team or Dropped |
| `docs/architecture.md`, `docs/adr/` | How the app is built and why |
| `docs/labs.md` | Lab orders and home sample visits (pharmacy work was dropped) |
| `docs/api.md`, `docs/openapi.json` | Every API route |
| `docs/rbac.md` | Who may call each route |
| `docs/ai-services.md`, `docs/ai-evals.md`, `docs/triage-rules.md` | AI features, their tests and the emergency rules |
| `docs/i18n.md` | Arabic and English |
| `docs/accessibility.md` | Accessibility checks and what was fixed |
| `docs/developer-guide.md` | Where code goes and how to add a route or a table |
| `docs/design-system.md` | Colours, components and writing rules for screens |
| `docs/model-cards.md` | One card per AI feature: what it does, limits, sign-off |
| `docs/database.md` | SQLite or PostgreSQL, migrations |
| `docs/mobile-api.md` | For mobile app developers |
| `docs/payments.md`, `docs/storage.md`, `docs/onboarding.md`, `docs/migration.md`, `docs/mpi.md` | Modules |
| `docs/security-testing.md`, `docs/security-keys.md`, `docs/rate-limits.md`, `docs/observability.md` | Security and running the app |
| `docs/runbooks/` | What to do when something breaks |
| `docs/migration-playbook.md` | Moving a hospital's existing records in, step by step |

## AI

- With no key, the app runs in **offline mock mode** (rule-based, deterministic) so every screen works.
- For real AI (Claude): set `ANTHROPIC_API_KEY` in `.env` (or run `ant auth login`), then restart. Model: `AI_MODEL` (default `claude-opus-5-5`).

## Data migration (hospitals & radiology centers)

Admin → **Data Migration** (`/admin/import`): import FHIR R4 bundles, CSV (patients / labs / imaging, Arabic headers OK), DICOM files or DICOMweb.
Nothing is written until the admin approves a preview; every import is a batch that can be rolled back. Demo files are in `sample-data/migration/`.
Optional: `ORTHANC_DICOMWEB_URL`, `ORTHANC_AUTH`, `OHIF_VIEWER_URL` (see `docker-compose.orthanc.yml` in the migration module).

## Optional

- Real video calls: set `JITSI_DOMAIN` (self-hosted Jitsi recommended for medical data).
- PostgreSQL 16 instead of SQLite: see `docs/database.md` (`docker compose up -d`, two settings, then migrate and seed).
- Reset demo data any time: `npm run db:seed`.
