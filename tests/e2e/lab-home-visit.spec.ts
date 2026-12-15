import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { DOCTOR, PATIENT, signIn } from "./helpers";

const LAB_DESK = "lab.desk@nilelab.demo";
const COLLECTOR = "collector@nilelab.demo";
const COLLECTOR_NAME = "Nile Lab collector (Hany)";

type Order = { id: string; number: string; status: string };

async function signedIn(page: Page, email: string, path: string) {
  await page.goto(`/login?next=${encodeURIComponent(path)}`);
  await signIn(page, email);
  await expect(page).toHaveURL(new RegExp(path.replace(/\//g, "\\/")));
}

/** The first day from tomorrow on that still has a free home-visit slot at this lab. */
async function firstFreeSlot(req: APIRequestContext, labId: string): Promise<{ date: string; time: string }> {
  for (let i = 1; i <= 14; i++) {
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" })
      .format(new Date(Date.now() + i * 24 * 3600 * 1000));
    const slots = await (await req.get(`/api/labs/${labId}/home-slots?date=${date}`)).json() as { time: string; available: boolean }[];
    const free = slots.find((s) => s.available);
    if (free) return { date, time: free.time };
  }
  throw new Error("No free home-visit slot in the next two weeks");
}

// The whole lab journey in the browser: the doctor orders tests, the patient books a
// home sample visit, the lab desk assigns a collector, the collector picks the sample
// up, the desk releases the results, and the patient reads them.
test("lab order with a home visit goes from the doctor's order to results the patient can read", async ({ browser }) => {
  test.setTimeout(120_000);

  // 1. Doctor orders HbA1c and hemoglobin for Ahmed.
  const doctorCtx = await browser.newContext();
  const doctor = await doctorCtx.newPage();
  await signedIn(doctor, DOCTOR, "/doctor/labs");
  const patients = await (await doctor.request.get("/api/doctor/patients")).json() as { id: string; name: string }[];
  const ahmed = patients.find((p) => p.name === "Ahmed Hassan")!;
  const before = new Set(((await (await doctor.request.get(`/api/lab-orders?patientId=${ahmed.id}`)).json()) as Order[]).map((o) => o.id));

  // The label wraps the select, so its name also carries the chosen option: match the start only.
  await doctor.getByLabel(/^Patient/).selectOption(ahmed.id);
  await doctor.getByRole("button", { name: "HbA1c", exact: true }).click();
  await doctor.getByRole("button", { name: "Hemoglobin", exact: true }).click();
  await doctor.getByRole("button", { name: "Send order (2)" }).click();
  await expect(doctor.getByRole("button", { name: "Send order (0)" })).toBeVisible();

  const after = (await (await doctor.request.get(`/api/lab-orders?patientId=${ahmed.id}`)).json()) as Order[];
  const order = after.find((o) => !before.has(o.id))!;
  expect(order, "the new order is listed").toBeTruthy();
  expect(order.status).toBe("requested");
  await expect(doctor.getByRole("article", { name: `Lab order ${order.number}` })).toBeVisible();
  await doctorCtx.close();

  // 2. Patient books a home visit with Nile Lab.
  const patientCtx = await browser.newContext();
  const patient = await patientCtx.newPage();
  await signedIn(patient, PATIENT, "/patient/labs");
  const labs = await (await patient.request.get("/api/labs")).json() as { id: string; name: string; areas: string[] }[];
  const nile = labs.find((l) => l.name.startsWith("Nile Lab"))!;
  const slot = await firstFreeSlot(patient.request, nile.id);

  const mine = patient.getByRole("article", { name: `Lab order ${order.number}` });
  await mine.getByRole("button", { name: /معمل النيل/ }).click();
  await mine.getByRole("button", { name: "زيارة منزلية", exact: true }).click();
  await mine.getByLabel("المنطقة").selectOption(nile.areas[0]);
  await mine.getByLabel(/^اليوم/).fill(slot.date);
  await mine.getByRole("button", { name: slot.time, exact: true }).click();
  await mine.getByLabel("العنوان بالتفصيل").fill("12 شارع النيل، الدور التالت، شقة 5");
  const book = mine.getByRole("button", { name: "تأكيد الحجز" });
  await expect(book).toBeDisabled();
  await mine.getByRole("checkbox").check();
  await expect(book).toBeEnabled();
  await book.click();
  await expect(mine).toContainText("زيارة منزلية");
  await expect(mine.getByRole("button", { name: "تأكيد الحجز" })).toHaveCount(0);

  // 3. Lab desk assigns the collector.
  const deskCtx = await browser.newContext();
  const desk = await deskCtx.newPage();
  await signedIn(desk, LAB_DESK, "/lab/dashboard");
  await desk.getByRole("button", { name: "محجوز", exact: true }).click();
  let card = desk.getByRole("article", { name: `Lab order ${order.number}` });
  await expect(card).toContainText("12 شارع النيل");
  await card.getByLabel("Collector for this home visit").selectOption({ label: COLLECTOR_NAME });
  await card.getByRole("button", { name: "Assign" }).click();
  await expect(card).toHaveCount(0);

  // 4. The collector sets off and collects the sample.
  const collectorCtx = await browser.newContext();
  const collector = await collectorCtx.newPage();
  await signedIn(collector, COLLECTOR, "/lab/dashboard");
  await collector.getByRole("button", { name: "متحدد مندوب", exact: true }).click();
  card = collector.getByRole("article", { name: `Lab order ${order.number}` });
  await expect(card).toContainText("12 شارع النيل");
  await card.getByRole("button", { name: "On the way" }).click();
  await expect(card).toHaveCount(0);
  await collector.getByRole("button", { name: "في الطريق", exact: true }).click();
  await card.getByRole("button", { name: "Sample collected" }).click();
  await expect(card).toHaveCount(0);
  await collectorCtx.close();

  // 5. The desk starts processing and releases the results.
  await desk.getByRole("button", { name: "العينة وصلت", exact: true }).click();
  card = desk.getByRole("article", { name: `Lab order ${order.number}` });
  await card.getByRole("button", { name: "Start processing" }).click();
  await expect(card).toHaveCount(0);
  await desk.getByRole("button", { name: "جاري التحليل", exact: true }).click();
  await card.getByLabel(/^HbA1c/).fill("6.1");
  await card.getByLabel(/^Hemoglobin/).fill("14.2");
  await card.getByRole("button", { name: "Release results" }).click();
  await expect(card).toHaveCount(0);
  await desk.getByRole("button", { name: "جاهز", exact: true }).click();
  await expect(card).toContainText("6.1");
  await deskCtx.close();

  // 6. The patient reads the results.
  await patient.reload();
  await expect(mine).toContainText("6.1 %");
  await expect(mine).toContainText("14.2 g/dL");
  await expect(mine).toContainText("المندوب: " + COLLECTOR_NAME);
  await patientCtx.close();
});
