import "server-only";
import { db } from "./db";
import { strArray } from "./http";
import { ageFrom } from "./clinical/risk";
import { checkMedicationSafety } from "./clinical/drugs";
import { egfrCkdEpi2021 } from "@/lib/egfr";

/**
 * Runs the deterministic safety check against allergies, chronic meds, still-active prescriptions,
 * and (T-062) chronic conditions, kidney function from the latest creatinine and daily dose limits.
 */
export async function safetyCheck(patientId: string, newDrugs: string[], doses: { medication: string; dosage: string; timesPerDay: number }[] = []) {
  const p = await db.patientProfile.findUniqueOrThrow({
    where: { id: patientId },
    include: { prescriptions: { where: { createdAt: { gte: new Date(Date.now() - 90 * 86400_000) }, status: "active" }, include: { items: true } } },
  });
  const now = Date.now();
  const activeRx = p.prescriptions.flatMap((rx) =>
    rx.items.filter((i) => rx.createdAt.getTime() + i.durationDays * 86400_000 > now).map((i) => i.medication)
  );
  const currentDrugs = [...strArray(p.currentMedications), ...activeRx];
  const age = ageFrom(p.dateOfBirth);
  const creat = await db.observation.findFirst({ where: { patientId, code: "creatinine", takenAt: { gte: new Date(now - 180 * 86400_000) } }, orderBy: { takenAt: "desc" } });
  const egfr = creat && (p.gender === "male" || p.gender === "female") ? egfrCkdEpi2021(creat.value, age, p.gender) : null;
  const conditions = strArray(p.chronicConditions);
  const result = checkMedicationSafety({ newDrugs, currentDrugs, allergies: strArray(p.allergies), ageYears: age, conditions, egfr, doses });
  return { ...result, checkedAgainst: { allergies: strArray(p.allergies), currentDrugs, conditions, egfr, creatinine: creat ? { value: creat.value, takenAt: creat.takenAt } : null } };
}
