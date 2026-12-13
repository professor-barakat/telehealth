import "server-only";
import { db } from "./db";
import { strArray } from "./http";
import { ageFrom } from "./clinical/risk";
import { checkMedicationSafety } from "./clinical/drugs";

/** Runs the deterministic safety check against allergies, chronic meds and still-active prescriptions. */
export async function safetyCheck(patientId: string, newDrugs: string[]) {
  const p = await db.patientProfile.findUniqueOrThrow({
    where: { id: patientId },
    include: { prescriptions: { where: { createdAt: { gte: new Date(Date.now() - 90 * 86400_000) } }, include: { items: true } } },
  });
  const now = Date.now();
  const activeRx = p.prescriptions.flatMap((rx) =>
    rx.items.filter((i) => rx.createdAt.getTime() + i.durationDays * 86400_000 > now).map((i) => i.medication)
  );
  const currentDrugs = [...strArray(p.currentMedications), ...activeRx];
  const result = checkMedicationSafety({
    newDrugs,
    currentDrugs,
    allergies: strArray(p.allergies),
    ageYears: ageFrom(p.dateOfBirth),
  });
  return { ...result, checkedAgainst: { allergies: strArray(p.allergies), currentDrugs } };
}
