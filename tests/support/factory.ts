// Small helpers to create isolated test records in the seeded test database.
import { db } from "@/server/db";
import { hashPassword } from "@/server/password";

let n = 0;
const uniq = () => `${Date.now().toString(36)}${(n++).toString(36)}`;

export async function makeDoctor(slotMinutes = 30) {
  const u = uniq();
  const user = await db.user.create({
    data: {
      email: `doc-${u}@test.local`, passwordHash: hashPassword("x"), name: `Dr Test ${u}`, role: "doctor",
      doctor: { create: { specialty: "Internal Medicine", licenseNumber: `L-${u}` } },
    },
    include: { doctor: true },
  });
  const doctor = user.doctor!;
  // available every day 08:00–20:00
  await db.availability.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ doctorId: doctor.id, dayOfWeek: d, startTime: "08:00", endTime: "20:00", slotMinutes })),
  });
  return { user, doctor };
}

export async function makePatient(extra: { allergies?: string[]; currentMedications?: string[] } = {}) {
  const u = uniq();
  const user = await db.user.create({
    data: {
      email: `pt-${u}@test.local`, passwordHash: hashPassword("x"), name: `Patient ${u}`, role: "patient",
      patient: {
        create: {
          dateOfBirth: new Date("1985-04-10"), gender: "female",
          allergies: extra.allergies ?? [], chronicConditions: [], currentMedications: extra.currentMedications ?? [],
        },
      },
    },
    include: { patient: true },
  });
  return { user, patient: user.patient! };
}

export function futureDate(daysAhead = 3) {
  const d = new Date(Date.now() + daysAhead * 86400_000);
  return d.toISOString().slice(0, 10);
}
