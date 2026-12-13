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
