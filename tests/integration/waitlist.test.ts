import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { bookAppointment, getSlots, rescheduleAppointment, joinWaitlist, fillFreedSlot, EMERGENCY_BOOKING_BLOCK_AR } from "@/server/scheduling";
import { clinicLocalToUtc } from "@/lib/time";
import { makeDoctor, makePatient, futureDate } from "../support/factory";

const status = async (p: Promise<unknown>) => { try { await p; return 200; } catch (e) { return (e as ApiError).status; } };

describe("time off (T-039)", () => {
  it("removes the slots it covers", async () => {
    const { doctor } = await makeDoctor(30);
    const date = futureDate(8);
    await db.timeOff.create({ data: { doctorId: doctor.id, startsAt: clinicLocalToUtc(date, "10:00"), endsAt: clinicLocalToUtc(date, "12:00") } });
    const { slots } = await getSlots(doctor.id, date);
    expect(slots).toHaveLength(20);
    expect(slots.map((s) => s.time)).not.toContain("10:30");
    expect(slots.map((s) => s.time)).toContain("12:00");
  });
});

describe("reschedule (T-039)", () => {
  it("moves an appointment and frees the old slot", async () => {
    const { doctor } = await makeDoctor();
    const { patient } = await makePatient();
    const date = futureDate(9);
    const apt = await bookAppointment({ patientId: patient.id, doctorId: doctor.id, date, time: "09:00", type: "initial" });
    await rescheduleAppointment(apt.id, date, "15:00");
    const { slots } = await getSlots(doctor.id, date);
    expect(slots.find((s) => s.time === "09:00")?.available).toBe(true);
    expect(slots.find((s) => s.time === "15:00")?.available).toBe(false);
  });

  it("refuses a taken slot", async () => {
    const { doctor } = await makeDoctor();
    const a = await makePatient();
    const b = await makePatient();
    const date = futureDate(9);
    await bookAppointment({ patientId: a.patient.id, doctorId: doctor.id, date, time: "09:00", type: "initial" });
    const apt = await bookAppointment({ patientId: b.patient.id, doctorId: doctor.id, date, time: "10:00", type: "initial" });
    expect(await status(rescheduleAppointment(apt.id, date, "09:00"))).toBe(409);
  });
});

describe("waitlist (T-040)", () => {
  it("books the first waiting patient into a freed slot", async () => {
    const { doctor } = await makeDoctor();
    const first = await makePatient();
    const waiting = await makePatient();
    const later = await makePatient();
    const date = futureDate(10);
    const apt = await bookAppointment({ patientId: first.patient.id, doctorId: doctor.id, date, time: "11:00", type: "initial" });
    const e1 = await joinWaitlist({ patientId: waiting.patient.id, doctorId: doctor.id, fromDate: futureDate(1), toDate: futureDate(12), autoBook: true });
    await joinWaitlist({ patientId: later.patient.id, doctorId: doctor.id, fromDate: futureDate(1), toDate: futureDate(12), autoBook: true });

    await db.appointment.update({ where: { id: apt.id }, data: { status: "cancelled", slotKey: null } });
    const r = await fillFreedSlot(doctor.id, apt.scheduledAt);
    expect(r).toEqual({ entryId: e1.id, action: "booked" });
    const booked = await db.appointment.findFirst({ where: { patientId: waiting.patient.id, doctorId: doctor.id } });
    expect(booked?.scheduledAt.toISOString()).toBe(apt.scheduledAt.toISOString());
    const note = await db.notification.findFirst({ where: { userId: waiting.user.id }, orderBy: { createdAt: "desc" } });
    expect(note?.title).toContain("قائمة الانتظار");
  });

  it("only tells the patient when they did not choose automatic booking", async () => {
    const { doctor } = await makeDoctor();
    const a = await makePatient();
    const w = await makePatient();
    const date = futureDate(11);
    const apt = await bookAppointment({ patientId: a.patient.id, doctorId: doctor.id, date, time: "13:00", type: "initial" });
    await joinWaitlist({ patientId: w.patient.id, doctorId: doctor.id, fromDate: date, toDate: date, autoBook: false });
    await db.appointment.update({ where: { id: apt.id }, data: { status: "cancelled", slotKey: null } });
    expect((await fillFreedSlot(doctor.id, apt.scheduledAt))?.action).toBe("offered");
    expect(await db.appointment.count({ where: { patientId: w.patient.id } })).toBe(0);
  });

  it("matches a specialty and skips patients outside their dates", async () => {
    const { doctor } = await makeDoctor();
    const a = await makePatient();
    const outside = await makePatient();
    const inside = await makePatient();
    const date = futureDate(12);
    const apt = await bookAppointment({ patientId: a.patient.id, doctorId: doctor.id, date, time: "14:00", type: "initial" });
    await joinWaitlist({ patientId: outside.patient.id, specialty: "Internal Medicine", fromDate: futureDate(20), toDate: futureDate(25), autoBook: true });
    const e = await joinWaitlist({ patientId: inside.patient.id, specialty: "Internal Medicine", fromDate: futureDate(1), toDate: futureDate(14), autoBook: true });
    await db.appointment.update({ where: { id: apt.id }, data: { status: "cancelled", slotKey: null } });
    expect((await fillFreedSlot(doctor.id, apt.scheduledAt))?.entryId).toBe(e.id);
  });

  it("allows at most 3 open entries per patient", async () => {
    const { doctor } = await makeDoctor();
    const p = await makePatient();
    for (let i = 0; i < 3; i++) await joinWaitlist({ patientId: p.patient.id, doctorId: doctor.id, fromDate: futureDate(1), toDate: futureDate(5), autoBook: true });
    expect(await status(joinWaitlist({ patientId: p.patient.id, doctorId: doctor.id, fromDate: futureDate(1), toDate: futureDate(5), autoBook: true }))).toBe(409);
  });
});

describe("emergency triage blocks booking (T-034)", () => {
  it("refuses to book for 24 hours after an emergency triage", async () => {
    const { doctor } = await makeDoctor();
    const { patient } = await makePatient();
    const t = await db.triage.create({ data: { patientId: patient.id, inputText: "وجع في صدري", suggestedSpecialty: "Cardiology", urgency: "emergency", redFlags: ["Chest pain"], advice: "" } });
    await expect(bookAppointment({ patientId: patient.id, doctorId: doctor.id, date: futureDate(4), time: "10:00", type: "initial", triageId: t.id })).rejects.toThrow(EMERGENCY_BOOKING_BLOCK_AR);
    const routine = await db.triage.create({ data: { patientId: patient.id, inputText: "متابعة", suggestedSpecialty: "Internal Medicine", urgency: "routine", redFlags: [], advice: "" } });
    expect((await bookAppointment({ patientId: patient.id, doctorId: doctor.id, date: futureDate(4), time: "10:00", type: "initial", triageId: routine.id })).status).toBe("scheduled");
  });

  it("refuses someone else's triage", async () => {
    const { doctor } = await makeDoctor();
    const a = await makePatient();
    const b = await makePatient();
    const t = await db.triage.create({ data: { patientId: a.patient.id, inputText: "x", suggestedSpecialty: "Internal Medicine", urgency: "routine", redFlags: [], advice: "" } });
    expect(await status(bookAppointment({ patientId: b.patient.id, doctorId: doctor.id, date: futureDate(4), time: "11:00", type: "initial", triageId: t.id }))).toBe(400);
  });
});
