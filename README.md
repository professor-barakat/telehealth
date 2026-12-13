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

The login page also has one-click demo buttons.

## AI

- With no key, the app runs in **offline mock mode** (rule-based, deterministic) so every screen works.
- For real AI (Claude): set `ANTHROPIC_API_KEY` in `.env` (or run `ant auth login`), then restart. Model: `AI_MODEL` (default `claude-opus-5-5`).

## Data migration (hospitals & radiology centers)

Admin → **Data Migration** (`/admin/import`): import FHIR R4 bundles, CSV (patients / labs / imaging, Arabic headers OK), DICOM files or DICOMweb.
Nothing is written until the admin approves a preview; every import is a batch that can be rolled back. Demo files are in `sample-data/migration/`.
Optional: `ORTHANC_DICOMWEB_URL`, `ORTHANC_AUTH`, `OHIF_VIEWER_URL` (see `docker-compose.orthanc.yml` in the migration module).

## Optional

- Real video calls: set `JITSI_DOMAIN` (self-hosted Jitsi recommended for medical data).
- Postgres instead of SQLite: change the datasource provider in `prisma/schema.prisma` and the adapter in `src/server/db.ts`, then `npm run setup`.
- Reset demo data any time: `npm run db:seed`.
