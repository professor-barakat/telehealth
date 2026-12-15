# Onboarding organizations (T-041) and tenant management (T-115)

An organization is a hospital, an imaging center or a lab. Each one has a status:

- **onboarding**: just added. A lab in onboarding doesn't show to patients and can't be booked.
- **active**: live. Only an admin can make it live, and only once its checklist is complete.
- **inactive**: switched off. Its partner API keys stop working at once; its data stays.

## The checklist

Built from the data itself (`src/server/tenants.ts`), so it can't drift from reality.

| Type | Required | Optional |
| --- | --- | --- |
| Lab | city, a manager account, address and hours, at least one test with a price, home-visit areas if it does home visits | |
| Hospital | city, code mappings | first data import, partner API key |
| Imaging center | city | code mappings, first data import, partner API key |

## Who does what

1. Admin adds the organization in **Organizations** (`/admin/organizations`).
2. For a lab, admin creates the lab manager's account there.
3. The manager signs in to the lab portal and fills in **Lab settings** (`/lab/settings`): address, hours, working days, home-visit areas, fee and capacity, the test price list (a known LOINC code fills in the unit), and the team (technicians and collectors).
4. For a hospital, admin maps codes and runs the first import in **Data Migration**, and issues an API key if their system will send results.
5. Admin presses **Go live**.

## Not built

- Self sign-up by an organization (today an admin starts every onboarding).
- Uploading a lab's price list as a file; tests are added one by one.
- Separate databases per tenant. All organizations share one database, separated by `hospitalId`/`labId` in every query.

## Lab price list as a file (T-041)

The lab manager can keep the whole price list in Excel:

1. **نزّل القائمة** on the lab settings page downloads `price-list.csv` (`GET /api/lab/tests?format=csv`), with a BOM so Excel shows the Arabic names.
2. Edit prices, add rows, save as CSV, and upload it. Column names may be English or Arabic (`code`/`الكود`, `name`, `name_ar`/`الاسم`, `price_egp`/`السعر`, and the optional `loinc`, `sample_type`, `fasting_hours`, `turnaround_hours`, `home_collection`, `active`). Arabic digits and "ج.م" are understood.
3. The upload first shows what would change (`POST /api/lab/tests/import` with `apply: false`): new tests, changed fields, and rows with problems with their line numbers.
4. **احفظ التغييرات** saves every good row in one transaction (`apply: true`) and writes one audit entry.

Rows with problems are never saved. A column the file leaves out, or a blank cell, keeps what the lab already has. Tests that aren't in the file are left alone; switch one off with the active column or the button in the list. At most 1000 rows per file.
