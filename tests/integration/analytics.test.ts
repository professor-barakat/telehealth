import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { platformKpis } from "@/server/analytics";
import { makeDoctor, makePatient } from "../support/factory";

describe("platform KPIs (T-103)", () => {
  it("counts appointments in a range and leaves out the rest", async () => {
    const { doctor } = await makeDoctor();
    const { patient } = await makePatient();
    // a far-off range nothing else in the test database touches
    await db.appointment.createMany({ data: [
      { patientId: patient.id, doctorId: doctor.id, scheduledAt: new Date("2031-03-03T08:00:00Z"), duration: 30, status: "completed" },
      { patientId: patient.id, doctorId: doctor.id, scheduledAt: new Date("2031-03-04T08:00:00Z"), duration: 30, status: "no-show" },
      { patientId: patient.id, doctorId: doctor.id, scheduledAt: new Date("2031-04-01T08:00:00Z"), duration: 30 },
    ] });
    const k = await platformKpis("2031-03-01", "2031-03-07", "day");
    expect(k.appointments.total).toBe(2);
    expect(k.appointments.noShowRate).toBe(0.5);
    expect(k.appointments.series).toHaveLength(7);
  });
  it("refuses a reversed or too-long range", async () => {
    await expect(platformKpis("2031-03-07", "2031-03-01", "day")).rejects.toBeInstanceOf(ApiError);
    await expect(platformKpis("2020-01-01", "2031-01-01", "week")).rejects.toBeInstanceOf(ApiError);
  });
});
