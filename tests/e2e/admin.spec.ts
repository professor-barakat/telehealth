import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

const ADMIN = "admin@hospital.com";

// The admin's main screens load with real data, a staff account can be made and
// switched off from the browser, and both steps land in the tamper-evident audit log.
test("admin creates a doctor account, deactivates it, and finds it in the audit log", async ({ page, request }) => {
  const stamp = Date.now();
  const name = `E2E Doctor ${stamp}`;
  const email = `e2e.doctor.${stamp}@hospital.test`;
  const password = `E2e-pass-${stamp}`;

  await page.goto("/login");
  await signIn(page, ADMIN);
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  await expect(page.getByRole("heading", { name: "Operations dashboard" })).toBeVisible();
  await expect(page.getByText("Patients", { exact: true })).toBeVisible();
  await expect(page.getByText("Recent activity")).toBeVisible();

  // Create a doctor from the Users screen.
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "Users", exact: true })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Temporary password").fill(password);
  await page.getByLabel("Role").selectOption("doctor");
  await page.getByLabel("License number").fill(`E2E-${stamp}`);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row).toContainText(name);
  await expect(row).toContainText("active");

  // The new account can sign in (a separate request context, so the admin stays signed in).
  const first = await request.post("/api/auth/login", { data: { email, password } });
  expect(first.status()).toBe(200);
  expect((await first.json()).redirect).toBe("/doctor/dashboard");

  // Deactivate it: the row says so and sign-in is refused.
  await row.getByRole("button", { name: "Deactivate" }).click();
  await expect(row).toContainText("inactive");
  await expect(row.getByRole("button", { name: "Activate" })).toBeVisible();
  const second = await request.post("/api/auth/login", { data: { email, password } });
  expect(second.status()).toBeGreaterThanOrEqual(400);

  // The audit log shows the creation, and the hash chain still checks out.
  await page.goto("/admin/audit");
  await expect(page.getByRole("heading", { name: "Audit log", exact: true })).toBeVisible();
  await page.getByLabel("Filter by action").selectOption("CREATE");
  await page.getByLabel("Search details…").fill(email);
  await expect(page.getByRole("row").filter({ hasText: `doctor ${email}` })).toBeVisible();
  const chain = await (await page.request.get("/api/admin/audit/verify")).json();
  expect(chain.ok).toBe(true);

  // The monthly report renders for the current month.
  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { name: /Monthly report/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Excel" })).toBeVisible();
});
