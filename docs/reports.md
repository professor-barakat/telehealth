# Monthly hospital report (T-167)

Admins open **Monthly Report** (`/admin/reports`), pick a month and get:

- **Summary**: appointments booked, completed, no-show and cancel rates, new patients, lab orders (with the home-visit share), imaging orders and net revenue.
- **Doctors**: booked, completed, no-show, cancelled and no-show rate per doctor, with the profile rating.
- **Weeks**: appointments and payments per week.

Two ways to take it away:

| Format | How |
|---|---|
| Excel | `GET /api/admin/reports/monthly?month=2026-11&format=xlsx`. Four sheets: Summary, Doctors, Weeks, Specialties. Each export is written to the audit log. |
| PDF | **Print / PDF** on the page, then the browser's "Save as PDF". The menu and top bar are hidden when printing. |

The workbook is written by `src/server/reports/xlsx.ts` with no extra package: an `.xlsx` is a zip of XML files, stored without compression. A test reads the zip back and checks every CRC; LibreOffice opens the file. The numbers come from the same KPI functions as the analytics API (T-103), so the report and the dashboard always agree.
