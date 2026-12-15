import { expect, test } from "@playwright/test";
import { DOCTOR, PATIENT, signIn } from "./helpers";

// A doctor writes a prescription in the browser. The live safety check must
// stop a penicillin drug for Ahmed (allergic to penicillin in the demo data),
// and a safe medicine must go through and reach the patient's history.
test("doctor writes a prescription after the allergy check, and the patient sees it", async ({ page, browser }) => {
  const tag = `e2e ${Date.now()}`;
  const frequency = `Every 8 hours (${tag})`;

  await page.goto("/login?next=%2Fdoctor%2Fprescription");
  await signIn(page, DOCTOR);
  await expect(page).toHaveURL(/\/doctor\/prescription/);

  const patients = await (await page.request.get("/api/doctor/patients")).json() as { id: string; name: string }[];
  const ahmed = patients.find((p) => p.name === "Ahmed Hassan");
  expect(ahmed, "Ahmed is one of the doctor's patients in the demo data").toBeTruthy();

  await page.goto(`/doctor/prescription?patient=${ahmed!.id}`);
  await expect(page.getByLabel("Patient", { exact: true })).toHaveValue(ahmed!.id);

  // 1. Augmentin contains amoxicillin: a severe allergy alert, and the button needs a reason.
  await page.getByLabel("Medicine (generic or brand)").fill("Augmentin");
  await page.getByLabel("Dose").fill("1 g");
  await page.getByLabel("Frequency (shown to patient)").fill(frequency);
  await expect(page.getByText(/severe · allergy/i)).toBeVisible();
  const override = page.getByRole("button", { name: "Prescribe with override" });
  await expect(override).toBeDisabled();
  await expect(page.getByLabel(/Override reason/)).toBeVisible();

  // 2. Swap to paracetamol: no alerts, and the plain Prescribe button is enabled.
  await page.getByLabel("Medicine (generic or brand)").fill("Paracetamol");
  await page.getByLabel("Dose").fill("500 mg");
  await expect(page.getByText("No known allergy or interaction issues.")).toBeVisible();
  await expect(page.getByLabel(/Override reason/)).toHaveCount(0);
  const prescribe = page.getByRole("button", { name: "Prescribe", exact: true });
  await expect(prescribe).toBeEnabled();
  await prescribe.click();

  await expect(page.getByText(/Prescription \S+ signed and saved\./)).toBeVisible();
  await expect(page.getByRole("link", { name: "Print / PDF" })).toBeVisible();
  const previous = page.locator("li").filter({ hasText: frequency });
  await expect(previous).toContainText("Paracetamol");

  // 3. The printable page shows the medicine.
  const href = await page.getByRole("link", { name: "Print / PDF" }).getAttribute("href");
  expect(href).toMatch(/^\/print\/rx\//);
  await page.goto(href!);
  await expect(page.getByText(frequency, { exact: false })).toBeVisible();

  // 4. The patient sees it in their medical history.
  const patient = await browser.newContext();
  const p = await patient.newPage();
  await p.goto("/login?next=%2Fpatient%2Fhistory");
  await signIn(p, PATIENT);
  await expect(p).toHaveURL(/\/patient\/history/);
  await expect(p.locator("li").filter({ hasText: frequency })).toContainText("Paracetamol");
  await patient.close();
});
