import { mkdirSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { DOCTOR, PATIENT } from "./helpers";

// Screenshots of the main screens on a phone and on a laptop, for a person to look over the design.
// They are not compared with anything; CI uploads the folder as the "screenshots" artifact.
// This file runs last, so the pages show the bookings, prescriptions and lab results made by the other tests.

const DIR = "screenshots";
mkdirSync(DIR, { recursive: true });

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const LAPTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

async function open(browser: Browser, size: typeof PHONE | typeof LAPTOP, email: string | null, arabic: boolean) {
  const context = await browser.newContext(size);
  if (arabic) {
    // The language switch's own cookie and storage, set before any page script runs.
    await context.addInitScript(() => { document.cookie = "th_lang=ar; path=/"; localStorage.setItem("th_lang", "ar"); });
  }
  const page = await context.newPage();
  if (email) {
    const r = await page.request.post("/api/auth/login", { data: { email, password: "Demo@1234" } });
    expect(r.status()).toBe(200);
  }
  return page;
}

async function shot(page: Page, path: string, name: string, before?: (p: Page) => Promise<void>) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  if (before) { await before(page); await page.waitForTimeout(600); }
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true });
}

const allergyAlert = async (p: Page) => {
  await p.getByLabel("Medicine (generic or brand)").fill("Augmentin");
  await p.getByLabel("Dose").fill("1 g");
  await p.getByLabel("Frequency (shown to patient)").fill("Every 12 hours after meals");
  await expect(p.getByText(/severe · allergy/i)).toBeVisible();
};

for (const [device, size] of [["phone", PHONE], ["laptop", LAPTOP]] as const) {
  test(`screenshots on a ${device}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const n = (i: number, name: string) => `${device}-${String(i).padStart(2, "0")}-${name}`;

    let page = await open(browser, size, null, false);
    await shot(page, "/", n(1, "home"));
    await shot(page, "/login", n(2, "login"));
    await page.context().close();

    page = await open(browser, size, null, true);
    await shot(page, "/login", n(3, "login-arabic"));
    await page.context().close();

    // The patient uses the app in Arabic.
    page = await open(browser, size, PATIENT, true);
    await shot(page, "/patient/dashboard", n(4, "patient-dashboard"));
    await shot(page, "/patient/appointments", n(5, "patient-booking"));
    await shot(page, "/patient/labs", n(6, "patient-labs"));
    await shot(page, "/patient/history", n(7, "patient-history"));
    await shot(page, "/patient/assistant", n(8, "patient-assistant"));
    if (device === "phone") {
      await shot(page, "/patient/dashboard", n(9, "patient-menu-open"), async (p) => {
        await p.getByRole("navigation", { name: "تنقّل سريع" }).getByRole("button").click();
      });
    }
    await page.context().close();

    page = await open(browser, size, DOCTOR, false);
    await shot(page, "/doctor/dashboard", n(10, "doctor-schedule"));
    await shot(page, "/doctor/prescription", n(11, "doctor-prescription-allergy-alert"), allergyAlert);
    await shot(page, "/doctor/labs", n(12, "doctor-labs"));
    await shot(page, "/doctor/patients", n(13, "doctor-patient-record"));
    await page.context().close();

    page = await open(browser, size, "lab.desk@nilelab.demo", false);
    await shot(page, "/lab/dashboard", n(14, "lab-desk"), async (p) => { await p.getByRole("button", { name: "جاهز", exact: true }).click(); });
    await page.context().close();

    page = await open(browser, size, "admin@hospital.com", false);
    await shot(page, "/admin/dashboard", n(15, "admin-dashboard"));
    await shot(page, "/admin/users", n(16, "admin-users"));
    await shot(page, "/admin/audit", n(17, "admin-audit"));
    await shot(page, "/admin/reports", n(18, "admin-monthly-report"));
    await page.context().close();
  });
}
