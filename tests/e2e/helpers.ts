import { expect, type Page } from "@playwright/test";

// Demo accounts from prisma/seed.ts. The password is public in the README.
export const DEMO_PASSWORD = "Demo@1234";
export const PATIENT = "ahmed.hassan@email.com";
export const DOCTOR = "dr.sarah@hospital.com";
export const DOCTOR_NAME = "Dr. Sarah El-Masry";

/** Fills the sign-in form on the current page (which must be /login) and submits it. */
export async function signIn(page: Page, email: string, password = DEMO_PASSWORD) {
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** Tomorrow's date in the clinic's time zone, as YYYY-MM-DD. */
export function tomorrowInCairo(): string {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
