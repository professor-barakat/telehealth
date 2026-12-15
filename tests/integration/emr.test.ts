import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { cleanList, diffList, updateClinicalRecord } from "@/server/emr";
import { makeDoctor, makePatient } from "../support/factory";

describe("clinical record edits (T-024)", () => {
  it("cleans lists: trims, drops blanks and repeats ignoring case", () => {
    expect(cleanList([" Penicillin ", "penicillin", "", "  Sulfa  drugs "])).toEqual(["Penicillin", "Sulfa drugs"]);
    expect(diffList(["Aspirin", "Metformin"], ["metformin", "Atorvastatin"])).toEqual({ added: ["Atorvastatin"], removed: ["Aspirin"] });
  });

  it("saves the change, audits what was added and removed, and flags a clash with a current medicine", async () => {
    const { user } = await makeDoctor();
    const { patient } = await makePatient({ currentMedications: ["Amoxicillin"] });
    const r = await updateClinicalRecord(patient.id, { allergies: ["Penicillin", " penicillin "], bloodType: "O+" }, { userId: user.id });
    expect(r.changed).toBe(true);
    expect(r.diffs.allergies).toEqual({ added: ["Penicillin"], removed: [] });
    expect(r.alerts.some((a) => a.kind === "allergy")).toBe(true);

    const p = await db.patientProfile.findUniqueOrThrow({ where: { id: patient.id } });
    expect(p.allergies).toEqual(["Penicillin"]);
    expect(p.bloodType).toBe("O+");
    const log = await db.auditLog.findFirst({ where: { resource: "patient_record", resourceId: patient.id }, orderBy: { createdAt: "desc" } });
    expect(log?.details).toContain("+Penicillin");
    expect(log?.details).toContain("bloodType: none → O+");
  });

  it("does nothing when nothing really changed", async () => {
    const { user } = await makeDoctor();
    const { patient } = await makePatient({ allergies: ["Sulfa"] });
    const r = await updateClinicalRecord(patient.id, { allergies: ["sulfa "] }, { userId: user.id });
    expect(r.changed).toBe(false);
    expect(await db.auditLog.count({ where: { resource: "patient_record", resourceId: patient.id } })).toBe(0);
  });
});
