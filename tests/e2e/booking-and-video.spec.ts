// T-043 and T-059: a patient books a visit in the browser, joins the video room, agrees to
// transcription, and the doctor then sees the consent and the transcript on their side.
import { expect, test } from "@playwright/test";
import { DOCTOR, DOCTOR_NAME, PATIENT, signIn, tomorrowInCairo } from "./helpers";

test("patient books, joins the video room, and the doctor sees the transcript", async ({ page, browser }) => {
  // A signed-out visit to a patient page goes to sign-in and comes back after it.
  await page.goto("/patient/appointments");
  await expect(page).toHaveURL(/\/login\?next=%2Fpatient%2Fappointments$/);
  await signIn(page, PATIENT);
  await expect(page).toHaveURL(/\/patient\/appointments$/);

  // Find a free slot tomorrow through the same API the page uses.
  const date = tomorrowInCairo();
  const doctors: { id: string; name: string }[] = await (await page.request.get("/api/doctors")).json();
  const doctor = doctors.find((d) => d.name === DOCTOR_NAME);
  expect(doctor, "the demo data has Dr. Sarah").toBeTruthy();
  const { slots }: { slots: { time: string; startsAt: string; available: boolean }[] } =
    await (await page.request.get(`/api/doctors/${doctor!.id}/slots?date=${date}`)).json();
  const slot = slots.find((s) => s.available);
  expect(slot, "Dr. Sarah has a free slot tomorrow").toBeTruthy();

  // Book it through the page.
  await page.getByRole("button", { name: new RegExp(`${DOCTOR_NAME}.*Internal Medicine`) }).click();
  await page.getByLabel("التاريخ", { exact: true }).fill(date);
  await page.getByRole("button", { name: slot!.time, exact: true }).click();
  await page.getByRole("button", { name: "تأكيد الحجز" }).click();
  await expect(page.getByText(`تم الحجز مع ${DOCTOR_NAME} يوم ${date} الساعة ${slot!.time}`)).toBeVisible();

  const mine: { id: string; scheduledAt: string; status: string }[] = await (await page.request.get("/api/appointments")).json();
  const booked = mine.find((a) => new Date(a.scheduledAt).getTime() === new Date(slot!.startsAt).getTime() && a.status !== "cancelled");
  expect(booked, "the new appointment is in the patient's list").toBeTruthy();

  // Join the video room. With no JITSI_DOMAIN the panel shows the local camera (a fake one here).
  await page.goto(`/patient/consultation?appointment=${booked!.id}`);
  await expect(page.getByRole("heading", { name: `Consultation with ${DOCTOR_NAME}` })).toBeVisible();
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(page.getByRole("button", { name: "Stop camera" })).toBeVisible();
  const track = await page.evaluate(() => (document.querySelector("video")?.srcObject as MediaStream | null)?.getVideoTracks()[0]?.readyState ?? null);
  expect(track).toBe("live");

  // Agree to transcription, then add one line of speech as the browser's speech API would.
  // Ahmed agreed to transcription in his settings, so a new visit may start with consent on.
  const agree = page.getByRole("button", { name: "أوافق" });
  const withdraw = page.getByRole("button", { name: "إلغاء الموافقة" });
  await expect(agree.or(withdraw)).toBeVisible();
  if (await agree.isVisible()) await agree.click();
  await expect(withdraw).toBeVisible();
  const said = "عندي صداع من يومين";
  const posted = await page.request.post(`/api/consultations/${booked!.id}/segments`, { data: { text: said } });
  expect(posted.ok()).toBe(true);
  await expect(page.getByText(said)).toBeVisible();

  // The doctor opens the same visit and sees the consent and the line.
  const doctorContext = await browser.newContext();
  const doc = await doctorContext.newPage();
  await doc.goto("/login");
  await signIn(doc, DOCTOR);
  await expect(doc).toHaveURL(/\/doctor\/dashboard$/);
  await doc.goto(`/doctor/consultation?appointment=${booked!.id}`);
  await expect(doc.getByRole("heading", { name: /^Consultation — / })).toBeVisible();
  await expect(doc.getByText("No transcription consent")).toHaveCount(0);
  await expect(doc.getByText(said)).toBeVisible();
  await doctorContext.close();
});
