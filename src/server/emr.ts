import "server-only";
// T-024: doctors keep a patient's allergies, chronic conditions, regular medicines and blood type up
// to date. Every change is audited with what was added and removed, and the patient's medicines are
// checked again against the new record, so a newly recorded allergy shows its clash at once.
import { db } from "./db";
import { ApiError, strArray } from "./http";
import { audit } from "./audit";
import { safetyCheck } from "./prescribing";
import { checkMedicationSafety, type SafetyAlert } from "./clinical/drugs";
import { ageFrom } from "./clinical/risk";

export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type ClinicalList = "allergies" | "chronicConditions" | "currentMedications";
export const CLINICAL_LISTS: ClinicalList[] = ["allergies", "chronicConditions", "currentMedications"];

export interface RecordChanges {
  allergies?: string[];
  chronicConditions?: string[];
  currentMedications?: string[];
  bloodType?: (typeof BLOOD_TYPES)[number] | null;
}

/** Trims, drops blanks and repeats (ignoring case), keeps the first spelling. */
export function cleanList(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const v = raw.replace(/\s+/g, " ").trim();
    const key = v.toLocaleLowerCase();
    if (!v || seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

export function diffList(before: string[], after: string[]): { added: string[]; removed: string[] } {
  const b = new Set(before.map((x) => x.toLocaleLowerCase()));
  const a = new Set(after.map((x) => x.toLocaleLowerCase()));
  return { added: after.filter((x) => !b.has(x.toLocaleLowerCase())), removed: before.filter((x) => !a.has(x.toLocaleLowerCase())) };
}

export async function updateClinicalRecord(patientId: string, changes: RecordChanges, by: { userId: string; ip?: string | null }) {
  const before = await db.patientProfile.findUnique({ where: { id: patientId } });
  if (!before) throw new ApiError(404, "Patient not found");
  if (before.mergedIntoId) throw new ApiError(409, "This record was merged into another one; edit that record instead");

  const data: Record<string, unknown> = {};
  const summary: string[] = [];
  const diffs: Partial<Record<ClinicalList, { added: string[]; removed: string[] }>> = {};
  for (const list of CLINICAL_LISTS) {
    const next = changes[list];
    if (next === undefined) continue;
    const cleaned = cleanList(next);
    const d = diffList(strArray(before[list]), cleaned);
    if (!d.added.length && !d.removed.length) continue;
    data[list] = cleaned;
    diffs[list] = d;
    summary.push(`${list}: ${[...d.added.map((x) => `+${x}`), ...d.removed.map((x) => `-${x}`)].join(", ")}`);
  }
  if (changes.bloodType !== undefined && changes.bloodType !== before.bloodType) {
    data.bloodType = changes.bloodType;
    summary.push(`bloodType: ${before.bloodType ?? "none"} → ${changes.bloodType ?? "none"}`);
  }
  if (!summary.length) return { changed: false, diffs, alerts: [] as SafetyAlert[] };

  await db.patientProfile.update({ where: { id: patientId }, data });
  await audit(by.userId, "UPDATE", "patient_record", patientId, summary.join("; "), by.ip ?? undefined);

  // Re-check everything the patient takes against the updated record, so a new allergy or condition
  // shows its clash with an existing medicine straight away.
  let alerts: SafetyAlert[] = [];
  if (diffs.allergies?.added.length || diffs.chronicConditions?.added.length || diffs.currentMedications?.added.length) {
    const ctx = (await safetyCheck(patientId, [])).checkedAgainst;
    if (ctx.currentDrugs.length) {
      alerts = checkMedicationSafety({
        newDrugs: ctx.currentDrugs, currentDrugs: [], allergies: ctx.allergies, conditions: ctx.conditions,
        egfr: ctx.egfr, ageYears: ageFrom(before.dateOfBirth),
      }).alerts;
    }
  }
  return { changed: true, diffs, alerts };
}
