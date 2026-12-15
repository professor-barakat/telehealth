import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { bookAppointment } from "@/server/scheduling";
import { addNoShowNudge, overbookingHint, CONFIRM_TITLE } from "@/server/noshow";
import { makeDoctor, makePatient, futureDate } from "../support/factory";

async function patientWithNoShows(doctorId: string, count: number) {
  const { patient } = await makePatient();
  for (let i = 1; i <= count; i++) {
    await db.appointment.create({ data: { patientId: patient.id, doctorId, scheduledAt: new Date(Date.now() - i * 30 * 86400_000), status: "no-show", duration: 30 } });
  }
  return patient;
}

describe("no-show score in use (T-067)", () => {
  it("adds one 'please confirm' reminder for a likely no-show, and only once", async () => {
    const { doctor } = await makeDoctor();
    const patient = await patientWithNoShows(doctor.id, 3);
    const apt = await bookAppointment({ patientId: patient.id, doctorId: doctor.id, date: futureDate(20), time: "08:00", type: "follow-up" });
    expect(await addNoShowNudge(apt.id)).toBe(true);
    expect(await addNoShowNudge(apt.id)).toBe(false);
    const r = await db.reminder.findMany({ where: { sourceId: apt.id, title: CONFIRM_TITLE } });
    expect(r).toHaveLength(1);
    expect(r[0].dueAt.getTime()).toBe(apt.scheduledAt.getTime() - 3 * 3600_000);
  });

  it("adds nothing for a regular attender", async () => {
    const { doctor } = await makeDoctor();
    const { patient } = await makePatient();
    for (let i = 1; i <= 3; i++) await db.appointment.create({ data: { patientId: patient.id, doctorId: doctor.id, scheduledAt: new Date(Date.now() - i * 30 * 86400_000), status: "completed", duration: 30 } });
    const apt = await bookAppointment({ patientId: patient.id, doctorId: doctor.id, date: futureDate(2), time: "11:00", type: "follow-up" });
    expect(await addNoShowNudge(apt.id)).toBe(false);
  });

  it("suggests extra bookings only on a full day, from the expected no-shows", async () => {
    const { doctor } = await makeDoctor(360); // two slots a day: 08:00 and 14:00
    const date = futureDate(21);
    const a = await patientWithNoShows(doctor.id, 3);
    await bookAppointment({ patientId: a.id, doctorId: doctor.id, date, time: "08:00", type: "follow-up" });
    const half = await overbookingHint(doctor.id, date);
    expect(half).toMatchObject({ booked: 1, freeSlots: 1, suggestExtra: 0 });

    const b = await patientWithNoShows(doctor.id, 3);
    await bookAppointment({ patientId: b.id, doctorId: doctor.id, date, time: "14:00", type: "follow-up" });
    const full = await overbookingHint(doctor.id, date);
    expect(full.freeSlots).toBe(0);
    expect(full.expectedNoShows).toBeGreaterThan(1);
    expect(full.suggestExtra).toBe(1);
    expect(full.likelyNoShows).toHaveLength(2);
  });
});
