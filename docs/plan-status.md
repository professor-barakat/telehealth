# Plan status

Every one of the plan's 191 tasks, compared with what is in this repository. Updated 15 December 2026.

| Status | Tasks | Meaning |
|---|---|---|
| Done | 62 | Built and tested here |
| Partly | 29 | Built in part; the note says what is missing |
| Not done | 42 | Needs a server, real data, the mobile app or a package not yet approved |
| Team | 52 | Meetings, decisions, legal work or work with real people |
| Dropped by Omar | 6 | Pharmacy tasks; labs with home visits were built instead |

| Task | Week | Owner | Title | Status | Note |
|---|---|---|---|---|---|
| T-001 | W1 | AI1 | Unified LLM gateway (providers, prompt registry, PII redaction, retries, AiCall log) | Done | Claude and an offline mock behind one interface; identifiers removed before sending; prompt fingerprint and every call saved in AIOutput. `src/server/ai` |
| T-002 | W1 | AI1 | AI eval harness (golden dataset, runner in CI, thresholds) | Done | Golden sets (40 triage, 6 lab reports, 13 guardrail texts) with marks, run in CI. `docs/ai-evals.md` |
| T-003 | W1 | AI2 | Python FastAPI ML service skeleton | Not done | Needs a separate Python service and a server. Scores run in TypeScript for now. |
| T-004 | W1 | AI2 | Data plan and data cards for models | Team | Needs real data and the data owner. |
| T-005 | W1 | BE1 | Move database from SQLite to Postgres 16 with migrations | Done | SQLite or Postgres 16 by setting, SQL migrations, and a CI job running every test on Postgres. `docs/database.md` |
| T-006 | W1 | BE1 | Split code into modules (modular monolith) with boundary lint | Done | Boundary rules in ESLint stop modules reaching into each other’s internals. `docs/architecture.md` |
| T-007 | W1 | BE2 | Object storage instead of local files (signed URLs) | Done | Local folder or S3-compatible bucket, 5-minute signed links. Signing checked against AWS's published examples, not yet on a real bucket. `docs/storage.md` |
| T-008 | W1 | BE2 | Job queue and outbox events | Done | Outbox table with retries, delivered by a cron route; no queue server needed. |
| T-009 | W1 | BE2 | Review migration module and write gaps | Done | Module reviewed and hardened: quarantine, code mappings, rollback, reconciliation. `docs/migration.md` |
| T-010 | W1 | DQ | Infrastructure as code (Terraform, Kubernetes) | Not done | Needs the cloud account and server. |
| T-011 | W1 | DQ | CI/CD pipeline | Partly | CI done (checks, tests, evals, build, security). Deployment (CD) needs the server. |
| T-012 | W1 | FE | Design system and tokens | Done | Tokens, components, right-to-left and writing rules in `docs/design-system.md`. |
| T-013 | W1 | FE | i18n framework (ar/en) | Done | Message files with Arabic plurals, direction and Cairo dates. `docs/i18n.md` |
| T-014 | W1 | TL | Architecture and ADRs | Done | `docs/architecture.md` and seven decisions in `docs/adr/`. |
| T-015 | W1 | TL | Sprint W1 ceremonies | Team | Meeting, people or decision work. |
| T-016 | W1 | TL | Backlog grooming on ClickUp | Team | Meeting, people or decision work. |
| T-017 | W1 | TL | Data protection law 151/2020 and data residency | Team | Legal decision on data residency. |
| T-018 | W1 | TL | Scale targets and capacity model | Team | Needs the team to agree the numbers; nothing to build until then. |
| T-019 | W2 | AI1 | Triage v2 in Egyptian Arabic (rules before LLM, structured output) | Done | Fixed emergency rules run before the model, Egyptian Arabic and Franco. `docs/triage-rules.md` |
| T-020 | W2 | AI1 | AI guardrails (input/output filters, emergency detector) | Done | Output checks for diagnosis, medicine changes, unknown citations and missing ER advice. |
| T-021 | W2 | AI2 | Lab report OCR v2 (Arabic/English) | Partly | Lab report reading through the AI extractor in Arabic and English; no separate OCR engine. |
| T-022 | W2 | AI2 | Map OCR lab names to LOINC with unit conversion | Done | Lab names mapped to LOINC with unit conversion. |
| T-023 | W2 | BE1 | Production auth: patient OTP, TOTP 2FA, refresh tokens, lockout | Done | Patient SMS code, TOTP 2FA, lockout. Refresh tokens replaced by server-side session revocation (ADR 003). |
| T-024 | W2 | BE1 | EMR API (allergies, conditions, meds, encounters, timeline, summary) | Done | Record APIs plus a doctor edit of allergies, conditions, medicines and blood type, audited and re-checked for clashes. |
| T-025 | W2 | BE2 | FHIR R4 data model mapping (toFhir/fromFhir) | Done | FHIR R4 mapping both ways (export and import). |
| T-026 | W2 | BE2 | Large imports on the queue (chunking, resume) | Not done | Imports still run in one request; chunking and resume need the queue on a server. |
| T-027 | W2 | DQ | Observability (logs, metrics, traces) | Partly | JSON logs with request ids and masked identifiers, Prometheus metrics. No tracing or Prometheus server yet. `docs/observability.md` |
| T-028 | W2 | DQ | Test automation framework (Vitest, Playwright, factories, coverage) | Partly | Vitest with a seeded test database, factories and coverage. Playwright not set up yet. `docs/testing.md` |
| T-029 | W2 | FE | Patient portal dashboard, profile, history | Done | From the original code. |
| T-030 | W2 | FE | OTP and 2FA login screens | Done | Code and 2FA screens. |
| T-031 | W2 | TL | Multi-tenancy with Postgres RLS | Partly | Row-level security on the 8 tables that belong to one lab or hospital, with a test on Postgres that one lab can’t read or write another’s rows. Patients, doctors and visits stay under the app’s own rules, since one patient can be seen at several hospitals. Production must connect as an ordinary database user. `docs/database.md` |
| T-032 | W2 | TL | Sprint W2 ceremonies | Team | Meeting, people or decision work. |
| T-033 | W2 | TL | Detailed RBAC permissions matrix | Done | Access table for every route, kept in sync by a test. `docs/rbac.md` |
| T-034 | W3 | AI1 | Link triage v2 to booking (specialty filter, emergency block) | Done | Specialty filter, and emergencies blocked from normal booking. |
| T-035 | W3 | AI1 | Speech-to-text in Egyptian Arabic | Partly | Browser speech recognition set to Egyptian Arabic; no trained Egyptian model. |
| T-036 | W3 | AI1 | AI monitoring dashboard v2 | Done | AI monitor v2: per-service calls, fallbacks, confidence, review outcomes, latency, flags and token use, with filters. |
| T-037 | W3 | AI2 | No-show prediction model v1 | Partly | Rule-based no-show score; a trained model needs real data. |
| T-038 | W3 | AI2 | OCR API and human review flow | Partly | Extraction API with doctor review before saving; no separate OCR queue. |
| T-039 | W3 | BE1 | Doctor schedules and advanced booking | Done | Schedules, time off and reschedule, with a reschedule screen for the patient. |
| T-040 | W3 | BE1 | Waitlist and automatic rebooking | Done | Waitlist with automatic offers when a slot frees up. |
| T-041 | W3 | BE2 | Onboarding for hospitals and imaging centers | Partly | Onboarding checklist, go-live, switch-off, and a lab price list uploaded as a CSV file with a preview. No self sign-up for new centers. `docs/onboarding.md` |
| T-042 | W3 | BE2 | CSV/FHIR import hardening | Done | Quarantine, code mappings and reconciliation. |
| T-043 | W3 | DQ | E2E tests: login, booking, tenancy | Done | Browser tests in `tests/e2e` for sign-in, booking, the video visit, prescriptions, a lab home visit and the admin screens, run by CI’s e2e job; tenancy covered by the integration tests. |
| T-044 | W3 | DQ | Full staging environment and seed | Not done | Needs the server. |
| T-045 | W3 | FE | Full booking UI | Done | From the original code, linked to triage. |
| T-046 | W3 | FE | Doctor portal schedule and patient record | Done | From the original code, with schedule settings added. |
| T-047 | W3 | TL | Tamper-evident audit log (hash chain) | Done | Hash-chained audit with a verify route. |
| T-048 | W3 | TL | Sprint W3 ceremonies | Team | Meeting, people or decision work. |
| T-049 | W3 | TL | M1 Core Alpha review and demo | Team | Meeting, people or decision work. |
| T-050 | W4 | AI1 | SOAP draft from transcript and notes | Done | From the original code. |
| T-051 | W4 | AI1 | ICD-10 suggestions v2 | Done | ICD-10 suggestions inside the SOAP draft. |
| T-052 | W4 | AI2 | Vitals anomaly and deterioration detection | Done | Vitals flags, with nurse-entered vitals alerting the doctor. |
| T-053 | W4 | AI2 | Risk score for doctor queue | Done | Risk queue from the original code. |
| T-054 | W4 | BE1 | Video consultation with LiveKit | Partly | Jitsi works if a domain is set; LiveKit needs a server. |
| T-055 | W4 | BE1 | e-Prescription (sign, lock, PDF with QR) | Done | Signed and locked prescriptions, printed with a QR code that opens the verify page. |
| T-056 | W4 | BE2 | HL7 v2 listener (ADT/ORU) | Partly | ADT and ORU parsing and a partner HTTP endpoint; a raw MLLP listener needs a server. |
| T-057 | W4 | BE2 | Orthanc and OHIF in the cloud | Not done | Needs the server. |
| T-058 | W4 | DQ | k6 load test baseline | Not done | Needs a staging server. |
| T-059 | W4 | DQ | E2E video and prescription flow | Partly | Browser tests for joining the video visit with transcription consent and for writing a prescription with the allergy check; real two-way video needs a Jitsi server. |
| T-060 | W4 | FE | Video UI for patient and doctor | Partly | Video screen exists; real calls need a video server. |
| T-061 | W4 | FE | Prescription and SOAP editor UI | Done | From the original code. |
| T-062 | W4 | TL | Drug interaction and allergy engine v2 | Done | Allergies, conditions, pregnancy, kidney function (eGFR) and dose limits. |
| T-063 | W4 | TL | Sprint W4 ceremonies | Team | Meeting, people or decision work. |
| T-064 | W4 | TL | Security review 1 (OWASP ASVS L2) | Partly | Static, dependency and dynamic scans in CI. A formal ASVS review is a team task. |
| T-065 | W5 | AI1 | Plain-language visit summary for patient | Done | Shown to the patient after the doctor signs. |
| T-066 | W5 | AI1 | Post-visit chatbot with RAG and citations | Partly | Answers from the patient's own record with citations; no medical reference library. |
| T-067 | W5 | AI2 | Use no-show score in scheduling (extra reminder, overbooking hint) | Done | Score in the doctor’s queue, an extra confirm reminder for high risk, and an overbooking hint on the dashboard. |
| T-068 | W5 | AI2 | Imaging assist v1 (chest X-ray) | Not done | The client asked to postpone imaging AI. |
| T-069 | W5 | BE1 | Notifications: SMS, WhatsApp, push, email (providers, templates, opt-out) | Partly | SMS, e-mail and push with templates and opt-out, through fake providers. Real ones need accounts. |
| T-070 | W5 | BE1 | Payments: Paymob/Fawry (signed webhooks, refunds) | Partly | Full flow with a fake gateway; Paymob and Fawry signatures checked. Real payments need merchant accounts. `docs/payments.md` |
| T-071 | W5 | BE2 | Production DICOM import pipeline | Partly | DICOM import from the original code; a production pipeline needs Orthanc on a server. |
| T-072 | W5 | BE2 | Pharmacy tenant and pharmacist role | Dropped by Omar | Pharmacy work dropped; labs with home visits instead. |
| T-073 | W5 | BE2 | DICOMweb pull from imaging centers | Partly | DICOMweb import route; needs a real imaging center to test. |
| T-074 | W5 | DQ | SAST/DAST in CI | Done | Own static and dynamic scanners plus dependency audit in CI (no CodeQL). `docs/security-testing.md` |
| T-075 | W5 | DQ | Backups and disaster recovery | Not done | Needs the server. |
| T-076 | W5 | DQ | API gateway, rate limiting, WAF, CDN | Partly | Request limits in the app (in memory, per server). Gateway, WAF and CDN need the server. `docs/rate-limits.md` |
| T-077 | W5 | FE | Doctor risk queue and pre-visit brief UI | Done | From the original code. |
| T-078 | W5 | FE | Chatbot and visit summary UI | Done | From the original code. |
| T-079 | W5 | TL | Consent management | Done | Consent history and screens. |
| T-080 | W5 | TL | Sprint W5 ceremonies | Team | Meeting, people or decision work. |
| T-081 | W5 | TL | M2 Clinical Beta: full visit end to end | Team | Meeting, people or decision work. |
| T-082 | W6 | AI1 | Pre-visit brief v2 and record Q&A | Done | Pre-visit brief and record questions for doctors. |
| T-083 | W6 | AI1 | Expand evals (dialects, Franco, typos) | Done | Golden sets include dialect, Franco and negations. |
| T-084 | W6 | AI2 | Risk model v2 and calibration | Not done | Needs real data. |
| T-085 | W6 | AI2 | MLOps model registry and versioning | Not done | Needs the ML service and a server. |
| T-086 | W6 | BE1 | Mobile API (/api/v1) and push tokens | Done | `/api/v1` with Bearer tokens and device tokens. `docs/mobile-api.md` |
| T-087 | W6 | BE1 | Lab and imaging orders and results | Done | Lab orders with home visits, and imaging orders with safety warnings (contrast and kidneys, MRI implants, pregnancy) and study linking. |
| T-088 | W6 | BE1 | Route e-prescription to pharmacy and dispensing | Dropped by Omar | Pharmacy work dropped; labs with home visits instead. |
| T-089 | W6 | BE2 | FHIR R4 export API | Done | Patient and everything export. |
| T-090 | W6 | BE2 | Master patient index and dedup | Done | Duplicate scan, reviewed merge, national ID lookup. `docs/mpi.md` |
| T-091 | W6 | DQ | E2E: migration, HL7, DICOM | Partly | Migration and HL7 covered by integration tests; DICOM not. |
| T-092 | W6 | DQ | Mobile CI: EAS builds | Not done | The mobile app isn't in this repo yet. |
| T-093 | W6 | FE | Patient app (Expo): auth, home, booking | Not done | The mobile API is ready; the Expo app isn't started. |
| T-094 | W6 | FE | Migration wizard UI v2 | Done | From the original code, with history and quarantine screens. |
| T-095 | W6 | TL | Mobile architecture review | Team | Meeting, people or decision work. |
| T-096 | W6 | TL | Sprint W6 ceremonies | Team | Meeting, people or decision work. |
| T-097 | W6 | TL | Scale: read replicas, partitioning, caching | Not done | Needs the server. |
| T-098 | W7 | AI1 | AI safety sign-off (model cards, kill switch) | Partly | Eight model cards in `docs/model-cards.md`; the clinical sign-off is the team’s. |
| T-099 | W7 | AI1 | Prompt caching and cost reduction | Done | System prompt and patient record cached; token counts in metrics. `docs/ai-services.md` |
| T-100 | W7 | AI1 | Pharmacist AI: substitutes and interaction check at dispensing | Dropped by Omar | Pharmacy work dropped; labs with home visits instead. |
| T-101 | W7 | AI2 | Imaging assist in OHIF and evaluation | Not done | Imaging AI postponed by the client. |
| T-102 | W7 | AI2 | Drift monitoring | Not done | Needs production data. |
| T-103 | W7 | BE1 | Admin analytics API (KPIs) | Done | KPI API, CSV export and admin panel. |
| T-104 | W7 | BE1 | Nurse and receptionist roles | Done | Nurse and reception portal (`/clinic/today`). |
| T-105 | W7 | BE2 | Migration rollback and reconciliation reports | Done | Reconciliation report per import. |
| T-106 | W7 | BE2 | Partner API keys and signed webhooks | Done | Hashed API keys with scopes and signed webhooks. |
| T-107 | W7 | BE2 | Drug stock and nearest pharmacy (geo search) | Dropped by Omar | Pharmacy work dropped; labs with home visits instead. |
| T-108 | W7 | DQ | Accessibility audit (WCAG 2.1 AA) | Partly | Checks on every push: the full jsx-a11y rule set and a scan for unnamed buttons and unlabelled fields. Fixed 40 unlabelled fields, icon-only buttons, low-contrast grey text, and added a skip link and Escape to close menus. A pass with real screen readers, in Arabic too, is still to do. `docs/accessibility.md` |
| T-109 | W7 | DQ | National load and stress testing | Not done | Needs the server. |
| T-110 | W7 | FE | Patient app: video, chatbot, vitals, push | Not done | Mobile app not started. |
| T-111 | W7 | FE | Pharmacist web portal | Dropped by Omar | Pharmacy work dropped; labs with home visits instead. |
| T-112 | W7 | TL | Compliance pack (retention, DPIA, AI policy, privacy) | Team | Legal and policy documents. |
| T-113 | W7 | TL | Sprint W7 ceremonies | Team | Meeting, people or decision work. |
| T-114 | W7 | TL | M3 Feature Complete review | Team | Meeting, people or decision work. |
| T-115 | W7 | TL | Admin dashboard v2 (real KPIs, tenant and user management) | Partly | KPIs, organizations and users. No separate database per hospital. |
| T-116 | W8 | AI1 | Improve AI from beta results | Not done | Needs beta results. |
| T-117 | W8 | AI1 | Fallback when the LLM is down (circuit breaker, rules) | Done | Circuit breaker with the rule-based fallback. |
| T-118 | W8 | AI2 | ML service performance | Not done | No ML service yet. |
| T-119 | W8 | AI2 | OCR for printed paper prescriptions at the pharmacy | Dropped by Omar | Pharmacy work dropped; labs with home visits instead. |
| T-120 | W8 | AI2 | Retrain no-show with beta data | Not done | Needs beta data. |
| T-121 | W8 | BE1 | Bug fixing (core) | Team | Meeting, people or decision work. |
| T-122 | W8 | BE1 | Video fallback for weak networks | Not done | Needs the video server. |
| T-123 | W8 | BE2 | Bug fixing (interop) | Team | Meeting, people or decision work. |
| T-124 | W8 | BE2 | Prepare pilot hospital migration | Team | Needs the pilot hospital. |
| T-125 | W8 | DQ | Full regression suite | Partly | The CI suite is the regression suite; no browser tests. |
| T-126 | W8 | DQ | Production environment | Not done | Needs the server. |
| T-127 | W8 | FE | Full Arabic/English translation for all portals | Partly | Shell and sign-in on message keys; most screens bilingual; some admin and lab screens, API errors and PDFs still English. |
| T-128 | W8 | FE | UI polish and bug fixing (web and mobile) | Team | Meeting, people or decision work. |
| T-129 | W8 | TL | Internal penetration test and fixes | Team | Meeting, people or decision work. |
| T-130 | W8 | TL | Sprint W8 ceremonies | Team | Meeting, people or decision work. |
| T-131 | W8 | TL | Secrets rotation and field encryption (national ID) | Done | National ID encrypted at rest, key rotation script. `docs/security-keys.md` |
| T-132 | W9 | AI1 | AI final evals and prompt freeze | Team | Meeting, people or decision work. |
| T-133 | W9 | AI1 | LLM services documentation | Done | `docs/ai-services.md` |
| T-134 | W9 | AI2 | ML models freeze and model cards | Not done | No trained models yet. |
| T-135 | W9 | AI2 | Model runbook | Done | `docs/runbooks/ai.md`: switching AI off, changing prompts, checking quality. |
| T-136 | W9 | BE1 | UAT fixes (core) | Team | Meeting, people or decision work. |
| T-137 | W9 | BE1 | API documentation (OpenAPI) | Done | `docs/openapi.json` built from the code, with the exact request body of 62 operations from Zod; a test keeps it in sync. `docs/api.md` |
| T-138 | W9 | BE2 | UAT fixes (interop) | Team | Meeting, people or decision work. |
| T-139 | W9 | BE2 | Pilot migration dry run on staging | Not done | Needs staging. |
| T-140 | W9 | DQ | RC testing and release checklist | Team | Meeting, people or decision work. |
| T-141 | W9 | DQ | Runbooks and on-call | Partly | Runbooks in `docs/runbooks/` and a health check at `/api/health`; the on-call rota needs the team and servers. |
| T-142 | W9 | FE | UAT fixes (web and mobile) | Team | Meeting, people or decision work. |
| T-143 | W9 | FE | Prepare Google Play and TestFlight release | Not done | Mobile app not started. |
| T-144 | W9 | TL | UAT with real doctors and users | Team | Meeting, people or decision work. |
| T-145 | W9 | TL | Sprint W9 ceremonies | Team | Meeting, people or decision work. |
| T-146 | W9 | TL | Code freeze and M4 release candidate | Team | Meeting, people or decision work. |
| T-147 | W10 | AI1 | Turn on AI in production with feature flags | Not done | Needs production. |
| T-148 | W10 | AI1 | AI hypercare | Team | Meeting, people or decision work. |
| T-149 | W10 | AI2 | Deploy ML service in shadow mode | Not done | Needs production. |
| T-150 | W10 | AI2 | ML monitoring in production | Not done | Needs production. |
| T-151 | W10 | BE1 | Hypercare core hotfixes | Team | Meeting, people or decision work. |
| T-152 | W10 | BE1 | Train doctors, reception and pharmacists | Team | Training people. Pharmacists are no longer in scope. |
| T-153 | W10 | BE2 | Pilot migration to production | Not done | Needs production. |
| T-154 | W10 | BE2 | Interop hotfixes | Team | Meeting, people or decision work. |
| T-155 | W10 | DQ | Production deployment v1.0.0 | Not done | Needs production. |
| T-156 | W10 | DQ | First week monitoring | Not done | Needs production. |
| T-157 | W10 | FE | Release app to pilot users | Not done | Mobile app not started. |
| T-158 | W10 | FE | Frontend hotfixes and feedback | Team | Meeting, people or decision work. |
| T-159 | W10 | TL | Go/No-Go and go-live | Team | Meeting, people or decision work. |
| T-160 | W10 | TL | Sprint W10 ceremonies | Team | Meeting, people or decision work. |
| T-161 | W10 | TL | Hypercare lead incident triage | Team | Meeting, people or decision work. |
| T-162 | W11 | AI1 | Improve prompts from real data | Not done | Needs real data. |
| T-163 | W11 | AI1 | AI cost report | Not done | Needs production. |
| T-164 | W11 | AI2 | Turn on models for doctors after shadow | Not done | Needs production. |
| T-165 | W11 | AI2 | First drift report | Not done | Needs production. |
| T-166 | W11 | BE1 | Core fixes from feedback | Team | Meeting, people or decision work. |
| T-167 | W11 | BE1 | Monthly hospital reports (PDF/Excel) | Done | Monthly report page with Excel download (4 sheets) and print to PDF; per-doctor table. `docs/reports.md` |
| T-168 | W11 | BE2 | Onboard a second hospital (template) | Partly | The onboarding checklist is the template; the second hospital is a team task. |
| T-169 | W11 | BE2 | Import and DICOM sync performance | Not done | Needs the server. |
| T-170 | W11 | DQ | DR drill on production | Not done | Needs production. |
| T-171 | W11 | DQ | Infra cost optimization | Not done | Needs production. |
| T-172 | W11 | FE | Mobile fixes and crash monitoring | Not done | Mobile app not started. |
| T-173 | W11 | FE | UX improvements from analytics | Team | Meeting, people or decision work. |
| T-174 | W11 | TL | Post-launch review and backlog v1.1 | Team | Meeting, people or decision work. |
| T-175 | W11 | TL | Sprint W11 ceremonies | Team | Meeting, people or decision work. |
| T-176 | W11 | TL | Access review and security patching | Team | Meeting, people or decision work. |
| T-177 | W12 | AI1 | AI governance plan | Team | Meeting, people or decision work. |
| T-178 | W12 | AI1 | Final AI results report | Team | Meeting, people or decision work. |
| T-179 | W12 | AI2 | Automatic retraining pipeline | Not done | Needs the ML service. |
| T-180 | W12 | AI2 | Final ML results report | Team | Meeting, people or decision work. |
| T-181 | W12 | BE1 | Tech debt and dependency upgrades | Team | Meeting, people or decision work. |
| T-182 | W12 | BE1 | Developer onboarding guide | Done | `docs/developer-guide.md`: where code goes, adding a route or a table, checks before a push. |
| T-183 | W12 | BE2 | Hospital migration playbook | Partly | Step-by-step playbook in `docs/migration-playbook.md`; it needs the pilot hospital to run. |
| T-184 | W12 | BE2 | Interop conformance report | Team | Meeting, people or decision work. |
| T-185 | W12 | DQ | Maintenance plan, SLOs, on-call handover | Team | Meeting, people or decision work. |
| T-186 | W12 | DQ | Test suite handover (docs/testing.md) | Done | `docs/testing.md` |
| T-187 | W12 | FE | Mobile release v1.0.1 and store submission | Not done | Mobile app not started. |
| T-188 | W12 | FE | Design system documentation | Done | Done with T-012: `docs/design-system.md`. |
| T-189 | W12 | TL | Handover pack and final documentation | Team | Meeting, people or decision work. |
| T-190 | W12 | TL | Sprint W12 ceremonies | Team | Meeting, people or decision work. |
| T-191 | W12 | TL | M6 handover and final presentation | Team | Meeting, people or decision work. |
