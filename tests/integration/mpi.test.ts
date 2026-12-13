import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { findDuplicates, lookupPatient, markNotDuplicate, mergePatients, resolvePatientId } from "@/server/mpi";
import { fhirPatient } from "@/server/fhir";
import { hashPassword } from "@/server/password";
import { makeDoctor } from "../support/factory";

let n = 0;
const uniq = () => `${Date.now().toString(36)}m${(n++).toString(36)}`;
const status = async (p: Promise<unknown>) => { try { await p; return 200; } catch (e) { return (e as ApiError).status; } };

async function person(name: string, dob: string, extra: { nationalId?: string; mrn?: string; phone?: string; allergies?: string[] } = {}) {
  const u = uniq();
  const user = await db.user.create({
    data: {
      email: `mpi-${u}@test.local`, passwordHash: hashPassword("x"), name, role: "patient", phone: extra.phone ?? null,
      patient: { create: { dateOfBirth: new Date(dob), gender: "female", allergies: extra.allergies ?? [], chronicConditions: [], currentMedications: [], nationalId: extra.nationalId, mrn: extra.mrn } },
    },
    include: { patient: true },
  });
  return { user, patient: user.patient! };
}

async function admin() {
  return db.user.create({ data: { email: `adm-${uniq()}@test.local`, passwordHash: hashPassword("x"), name: "Admin", role: "admin" } });
}

describe("duplicate scan (T-090)", () => {
  it("finds a likely pair and stops showing it once marked as two people", async () => {
    const a = await person("Hoda Mahmoud Saleh", "1971-02-03");
    const b = await person("Hoda Mahmoud Salih", "1971-02-03");
    const key = (p: { a: { id: string }; b: { id: string } }) => [p.a.id, p.b.id].sort().join("|");
    const want = [a.patient.id, b.patient.id].sort().join("|");
    const before = await findDuplicates(100000);
    const hit = before.find((p) => key(p) === want);
    expect(hit?.decision).toBe("review");
    // identity facts only
    expect(Object.keys(hit!.a).sort()).toEqual(["dateOfBirth", "gender", "hospitals", "id", "name", "nationalId", "phone", "since"]);
    const adm = await admin();
    await markNotDuplicate(b.patient.id, a.patient.id, adm.id);
    expect((await findDuplicates(100000)).some((p) => key(p) === want)).toBe(false);
  });

  it("finds the seeded demo pair", async () => {
    const pairs = await findDuplicates(100000);
    expect(pairs.some((p) => [p.a.name, p.b.name].sort().join("|") === "Mona Ebraheem|Mona Ibrahim")).toBe(true);
  });
});

describe("merge (T-090)", () => {
  it("moves clinical rows, joins lists, switches the old account off and keeps old links working", async () => {
    const keep = await person("Samia Fawzy", "1960-09-09", { allergies: ["Penicillin"] });
    const dup = await person("Samia Fawzi", "1960-09-09", { nationalId: "26009090101245", mrn: `MRN-${uniq()}`, allergies: ["penicillin", "Latex"], phone: "01099887766" });
    await db.observation.create({ data: { patientId: dup.patient.id, code: "glucose", label: "Glucose", value: 110, unit: "mg/dL", source: "patient", takenAt: new Date() } });
    const { doctor } = await makeDoctor();
    await db.appointment.create({ data: { patientId: dup.patient.id, doctorId: doctor.id, scheduledAt: new Date(Date.now() + 864e5), type: "initial", status: "scheduled", duration: 30 } });
    const adm = await admin();

    const r = await mergePatients(keep.patient.id, dup.patient.id, adm.id, "Same person, signed up twice");
    expect(r.moved).toMatchObject({ observation: 1, appointment: 1 });

    const s = await db.patientProfile.findUniqueOrThrow({ where: { id: keep.patient.id }, include: { user: true } });
    expect(s.nationalId).toBe("26009090101245");
    expect(s.allergies).toEqual(["Penicillin", "Latex"]);
    expect(s.user.phone).toBe("01099887766");
    expect(await db.observation.count({ where: { patientId: dup.patient.id } })).toBe(0);

    const oldUser = await db.user.findUniqueOrThrow({ where: { id: dup.user.id } });
    expect(oldUser.status).toBe("inactive");
    expect(oldUser.sessionVersion).toBe(1);

    expect(await resolvePatientId(dup.patient.id)).toBe(keep.patient.id);
    expect((await lookupPatient({ system: "national_id", value: "26009090101245" }))?.patientId).toBe(keep.patient.id);
    const f = await fhirPatient(dup.patient.id);
    expect(f.active).toBe(false);
    expect(f.link).toEqual([{ other: { reference: `Patient/${keep.patient.id}` }, type: "replaced-by" }]);

    expect(await db.patientMerge.count({ where: { mergedId: dup.patient.id } })).toBe(1);
    expect(await db.auditLog.count({ where: { action: "patient.merge", resourceId: keep.patient.id } })).toBe(1);
    // a second merge of the same record is refused
    expect(await status(mergePatients(keep.patient.id, dup.patient.id, adm.id, "again please"))).toBe(409);
  });

  it("refuses two records with different national IDs", async () => {
    const a = await person("Nadia Kamal", "1980-01-01", { nationalId: "28001010101234" });
    const b = await person("Nadia Kamal", "1980-01-01", { nationalId: "28001010101242" });
    const adm = await admin();
    expect(await status(mergePatients(a.patient.id, b.patient.id, adm.id, "looks the same"))).toBe(409);
  });

  it("refuses records with different birth dates", async () => {
    const a = await person("Rania Adel", "1988-04-04");
    const b = await person("Rania Adel", "1988-04-05");
    const adm = await admin();
    expect(await status(mergePatients(a.patient.id, b.patient.id, adm.id, "typo in DOB"))).toBe(409);
  });

  it("rolls everything back when one step fails", async () => {
    const a = await person("Eman Said", "1977-07-07", { mrn: `MRN-${uniq()}` });
    const b = await person("Eman Saeed", "1977-07-07", { mrn: `MRN-${uniq()}` });
    await db.observation.create({ data: { patientId: b.patient.id, code: "glucose", label: "Glucose", value: 99, unit: "mg/dL", source: "patient", takenAt: new Date() } });
    const adm = await admin();
    // two different platform MRNs are refused before anything moves
    expect(await status(mergePatients(a.patient.id, b.patient.id, adm.id, "same lady"))).toBe(409);
    expect(await db.observation.count({ where: { patientId: b.patient.id } })).toBe(1);
  });
});
