import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { CurrentUser } from "@/server/auth";
import { cancelImagingOrder, createImagingOrder, linkImagingStudy, listImagingOrders } from "@/server/imaging";
import { futureDate, makeDoctor, makePatient } from "../support/factory";

async function setup() {
  const d = await makeDoctor();
  const p = await makePatient({ currentMedications: ["Metformin"] });
  await db.appointment.create({ data: { patientId: p.patient.id, doctorId: d.doctor.id, scheduledAt: new Date(`${futureDate(2)}T09:00:00Z`), duration: 30, status: "scheduled" } });
  const doctor: CurrentUser = { id: d.user.id, name: d.user.name, email: d.user.email, role: "doctor", patientId: null, doctorId: d.doctor.id };
  const patient: CurrentUser = { id: p.user.id, name: p.user.name, email: p.user.email, role: "patient", patientId: p.patient.id, doctorId: null };
  return { doctor, patient, patientId: p.patient.id };
}

describe("imaging orders (T-087)", () => {
  it("orders a CT with contrast, records warnings, notifies the patient and hides warnings from them", async () => {
    const { doctor, patient, patientId } = await setup();
    await db.observation.create({ data: { patientId, code: "creatinine", label: "Creatinine", value: 2.1, unit: "mg/dL", takenAt: new Date() } });
    const { order, warnings } = await createImagingOrder(doctor, { patientId, modality: "CT", bodyPart: "Abdomen", clinicalQuestion: "Right lower pain, appendicitis?", contrast: true });
    expect(order.number).toMatch(/^IMG-\d{4}-\d{4}$/);
    expect(warnings.map((w) => w.code)).toEqual(expect.arrayContaining(["metformin"]));
    expect(warnings.some((w) => w.code === "low_egfr" || w.code === "reduced_egfr")).toBe(true);
    expect(await db.notification.count({ where: { userId: patient.id, title: "طلب أشعة جديد" } })).toBe(1);

    const asDoctor = await listImagingOrders(doctor, { patientId });
    expect(asDoctor[0].warnings.length).toBeGreaterThan(0);
    const asPatient = await listImagingOrders(patient);
    expect(asPatient[0].warnings).toEqual([]);
    expect(asPatient[0].prep.length).toBeGreaterThan(0);
  });

  it("drops contrast on an X-ray and refuses a doctor with no link to the patient", async () => {
    const { doctor, patientId } = await setup();
    const { order } = await createImagingOrder(doctor, { patientId, modality: "CR", bodyPart: "Chest", clinicalQuestion: "Cough for 3 weeks", contrast: true });
    expect(order.contrast).toBe(false);
    const other = await makeDoctor();
    const stranger: CurrentUser = { ...doctor, id: other.user.id, doctorId: other.doctor.id };
    await expect(createImagingOrder(stranger, { patientId, modality: "CR", bodyPart: "Chest", clinicalQuestion: "x-ray" })).rejects.toMatchObject({ status: 403 });
    await expect(cancelImagingOrder(stranger, order.id, "not mine")).rejects.toMatchObject({ status: 403 });
  });

  it("links an arrived study (reported when it has a report) and only the patient's own study", async () => {
    const { doctor, patientId } = await setup();
    const { order } = await createImagingOrder(doctor, { patientId, modality: "US", bodyPart: "Abdomen", clinicalQuestion: "Gallstones?" });
    const other = await makePatient();
    const foreign = await db.imagingStudy.create({ data: { patientId: other.patient.id, modality: "US", description: "US abdomen", studyDate: new Date() } });
    await expect(linkImagingStudy(doctor, order.id, foreign.id)).rejects.toMatchObject({ status: 400 });
    const study = await db.imagingStudy.create({ data: { patientId, modality: "US", description: "US abdomen", studyDate: new Date(), reportText: "Normal gallbladder." } });
    expect((await linkImagingStudy(doctor, order.id, study.id)).status).toBe("reported");
    await expect(cancelImagingOrder(doctor, order.id, "too late")).rejects.toMatchObject({ status: 409 });
  });

  it("cancels a requested order with a reason", async () => {
    const { doctor, patientId } = await setup();
    const { order } = await createImagingOrder(doctor, { patientId, modality: "MR", bodyPart: "Knee", clinicalQuestion: "Meniscus tear?" });
    const c = await cancelImagingOrder(doctor, order.id, "Patient had it done elsewhere");
    expect(c.status).toBe("cancelled");
  });
});
