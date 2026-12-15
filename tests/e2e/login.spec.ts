// T-043: signing in through the real page, for each portal, plus the failure and language cases.
import { expect, test } from "@playwright/test";
import { DOCTOR, PATIENT, signIn } from "./helpers";

test("a patient signs in and lands on the patient dashboard", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, PATIENT);
  await expect(page).toHaveURL(/\/patient\/dashboard$/);
  // A patient cannot open another portal: the server sends them back home.
  await page.goto("/doctor/dashboard");
  await expect(page).toHaveURL(/\/patient\/dashboard$/);
});

test("a doctor signs in and lands on the doctor dashboard", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, DOCTOR);
  await expect(page).toHaveURL(/\/doctor\/dashboard$/);
});

test("lab staff sign in and land on the lab dashboard", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "lab.desk@nilelab.demo");
  await expect(page).toHaveURL(/\/lab\/dashboard$/);
});

test("a wrong password shows an error and stays on the sign-in page", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "fatma.ali@email.com", "not-the-password");
  // Next.js keeps an empty route announcer with role="alert" too, so pick ours by its text.
  await expect(page.getByRole("alert").filter({ hasText: "Wrong email or password" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("the sign-in page switches to Arabic, right to left", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "عربي" }).click();
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});
