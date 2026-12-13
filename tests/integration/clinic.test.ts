import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { hashPassword } from "@/server/password";
import { makeDoctor, makePatient, futureDate } from "../support/factory";
import {
  bookForPatient, cancelForPatient, checkIn, clinicDay, clinicStaff, recordVitals, setAssignments, vitalAlerts,
} from "@/server/clinic";
import type { CurrentUser } from "@/server/auth";

let n = 0;
async function makeStaff(role: "nurse" | "receptionist", doctorIds: string[]) {
  const u = await db.user.create({ data: { email: `${role}-${Date.now()}-${n++}@test.local`, passwordHash: hashPassword("x"), name: `${role} ${n}`, role } });
  if (doctorIds.length) await setAssignments(u.id, doctorIds);
  const cu: CurrentUser = { id: u.id, name: u.name, email: u.email, role, patientId: null, doctorId: null };
  return cu;
}

async function todayAppointment(doctorId: string, patientId: string) {
  // "now" is always today in the clinic's time zone, whatever time the tests run
  return db.appointment.create({ data: { doctorId, patientId, scheduledAt: new Date(), duration: 30, reason: "chest tightness" } });
}

describe("nurse and receptionist roles (T-104)", () => {
  it("only shows the assigned doctors' appointments, and hides clinical fields from reception", async () => {
    const mine = await makeDoctor(); const other = await makeDoctor();
    const { patient } = await makePatient({ allergies: ["penicillin"] });
    const a = await todayAppointment(mine.doctor.id, patient.id);
    const b = await todayAppointment(other.doctor.id, patient.id);

    const rec = await clinicStaff(await makeStaff("receptionist", [mine.doctor.id]));
    const recRows = await clinicDay(rec);
    expect(recRows.map((r) => r.id)).toContain(a.id);
    expect(recRows.map((r) => r.id)).not.toContain(b.id);
    const row = recRows.find((r) => r.id === a.id)!;
    expect(row).not.toHaveProperty("reason");
    expect(row).not.toHaveProperty("allergies");

    const nurse = await clinicStaff(await makeStaff("nurse", [mine.doctor.id]));
    const nurseRow = (await clinicDay(nurse)).find((r) => r.id === a.id)!;
    expect(nurseRow).toMatchObject({ reason: "chest tightness", allergies: ["penicillin"] });
    expect(nurseRow.patient).not.toHaveProperty("phone");

    // another doctor's appointment looks the same as a missing one
    await expect(checkIn(rec, b.id)).rejects.toMatchObject({ status: 404 });
  });

  it("refuses staff with no assigned doctor", async () => {
    await expect(clinicStaff(await makeStaff("nurse", []))).rejects.toMatchObject({ status: 403 });
  });

  it("checks a patient in once, notifies the doctor, then lets the nurse record vitals", async () => {
    const { user: docUser, doctor } = await makeDoctor();
    const { patient } = await makePatient();
    const apt = await todayAppointment(doctor.id, patient.id);
    const nurse = await clinicStaff(await makeStaff("nurse", [doctor.id]));
    const rec = await clinicStaff(await makeStaff("receptionist", [doctor.id]));

    await expect(recordVitals(nurse, apt.id, { heart_rate: 80 })).rejects.toMatchObject({ status: 409 }); // not arrived yet
    await checkIn(rec, apt.id);
    await expect(checkIn(nurse, apt.id)).rejects.toMatchObject({ status: 409 });
    expect(await db.notification.count({ where: { userId: docUser.id, title: "Patient arrived" } })).toBe(1);

    await expect(recordVitals(rec, apt.id, { heart_rate: 80 })).rejects.toMatchObject({ status: 403 });
    await expect(recordVitals(nurse, apt.id, {})).rejects.toThrow();
    await expect(recordVitals(nurse, apt.id, { bp_systolic: 80, bp_diastolic: 120 })).rejects.toThrow(); // diastolic above systolic
    await expect(recordVitals(nurse, apt.id, { heart_rate: 900 })).rejects.toThrow();

    const ok = await recordVitals(nurse, apt.id, { bp_systolic: 128, bp_diastolic: 82, heart_rate: 76, spo2: 98, temperature: 36.8 });
    expect(ok).toEqual({ saved: 5, alerts: [] });
    const obs = await db.observation.findMany({ where: { patientId: patient.id } });
    expect(obs).toHaveLength(5);
    expect(obs.every((o) => o.verified && o.verifiedBy === nurse.userId)).toBe(true);

    const bad = await recordVitals(nurse, apt.id, { spo2: 88, bp_systolic: 190, bp_diastolic: 110 });
    expect(bad.alerts).toHaveLength(2);
    expect(await db.notification.count({ where: { userId: docUser.id, title: "Abnormal vital signs" } })).toBe(1);
  });

  it("lets reception book and cancel only for its doctors", async () => {
    const mine = await makeDoctor(); const other = await makeDoctor();
    const { user: ptUser, patient } = await makePatient();
    const rec = await clinicStaff(await makeStaff("receptionist", [mine.doctor.id]));
    const nurse = await clinicStaff(await makeStaff("nurse", [mine.doctor.id]));
    const date = futureDate(4);

    await expect(bookForPatient(rec, { patientId: patient.id, doctorId: other.doctor.id, date, time: "10:00" })).rejects.toMatchObject({ status: 403 });
    await expect(bookForPatient(nurse, { patientId: patient.id, doctorId: mine.doctor.id, date, time: "10:00" })).rejects.toMatchObject({ status: 403 });
    const booked = await bookForPatient(rec, { patientId: patient.id, doctorId: mine.doctor.id, date, time: "10:00" });
    expect(await db.notification.count({ where: { userId: ptUser.id, title: "Appointment booked" } })).toBe(1);

    await expect(checkIn(rec, booked.id)).rejects.toMatchObject({ status: 409 }); // not today
    const c = await cancelForPatient(rec, booked.id);
    expect(c.status).toBe("cancelled");
    expect((await db.appointment.findUniqueOrThrow({ where: { id: booked.id } })).slotKey).toBeNull();
  });

  it("only assigns nurses and receptionists, and only to real doctors", async () => {
    const { user: doc } = await makeDoctor();
    await expect(setAssignments(doc.id, [])).rejects.toMatchObject({ status: 400 });
    const nurse = await makeStaff("nurse", []);
    await expect(setAssignments(nurse.id, ["nope"])).rejects.toMatchObject({ status: 400 });
  });
});

describe("vital alerts", () => {
  it("flags readings the doctor should hear about now", () => {
    expect(vitalAlerts({ bp_systolic: 120, bp_diastolic: 80, spo2: 97, heart_rate: 70, temperature: 37 })).toEqual([]);
    expect(vitalAlerts({ temperature: 39.8 })).toEqual(["Temperature 39.8°C"]);
    expect(vitalAlerts({ glucose: 55 })).toHaveLength(1);
  });
});
