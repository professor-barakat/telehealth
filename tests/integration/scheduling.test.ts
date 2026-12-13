import { describe, expect, it } from "vitest";
import { getSlots, bookAppointment } from "@/server/scheduling";
import { ApiError } from "@/server/http";
import { makeDoctor, makePatient, futureDate } from "../support/factory";

describe("scheduling", () => {
  it("lists slots from weekly availability", async () => {
    const { doctor } = await makeDoctor(30);
    const { slots, slotMinutes } = await getSlots(doctor.id, futureDate(5));
    expect(slotMinutes).toBe(30);
    expect(slots).toHaveLength(24); // 08:00–20:00 in 30-minute slots
    expect(slots.every((s) => s.available)).toBe(true);
  });

  it("books a slot and marks it taken", async () => {
    const { doctor } = await makeDoctor();
    const { patient } = await makePatient();
    const date = futureDate(5);
    const apt = await bookAppointment({ patientId: patient.id, doctorId: doctor.id, date, time: "10:00", type: "initial" });
    expect(apt.status).toBe("scheduled");
    const { slots } = await getSlots(doctor.id, date);
    expect(slots.find((s) => s.time === "10:00")?.available).toBe(false);
  });

  it("refuses a second patient on the same slot with 409", async () => {
    const { doctor } = await makeDoctor();
    const a = await makePatient();
    const b = await makePatient();
    const date = futureDate(6);
    await bookAppointment({ patientId: a.patient.id, doctorId: doctor.id, date, time: "11:00", type: "initial" });
    await expect(bookAppointment({ patientId: b.patient.id, doctorId: doctor.id, date, time: "11:00", type: "initial" }))
      .rejects.toMatchObject({ status: 409 });
  });

  it("lets only one of two racing requests win", async () => {
    const { doctor } = await makeDoctor();
    const a = await makePatient();
    const b = await makePatient();
    const date = futureDate(7);
    const results = await Promise.allSettled([
      bookAppointment({ patientId: a.patient.id, doctorId: doctor.id, date, time: "12:00", type: "initial" }),
      bookAppointment({ patientId: b.patient.id, doctorId: doctor.id, date, time: "12:00", type: "initial" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect((rejected.reason as ApiError).status).toBe(409);
  });

  it("stops a patient holding two overlapping appointments", async () => {
    const d1 = await makeDoctor();
    const d2 = await makeDoctor();
    const { patient } = await makePatient();
    const date = futureDate(8);
    await bookAppointment({ patientId: patient.id, doctorId: d1.doctor.id, date, time: "09:00", type: "initial" });
    await expect(bookAppointment({ patientId: patient.id, doctorId: d2.doctor.id, date, time: "09:30", type: "initial" }))
      .rejects.toMatchObject({ status: 409 });
  });

  it("rejects past dates and times outside availability", async () => {
    const { doctor } = await makeDoctor();
    const { patient } = await makePatient();
    await expect(bookAppointment({ patientId: patient.id, doctorId: doctor.id, date: "2020-01-01", time: "10:00", type: "initial" }))
      .rejects.toMatchObject({ status: 400 });
    await expect(bookAppointment({ patientId: patient.id, doctorId: doctor.id, date: futureDate(9), time: "23:00", type: "initial" }))
      .rejects.toMatchObject({ status: 400 });
  });
});
