import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { STANDARD_CODES } from "@/lib/migration/codes";

const VITALS = new Set(["bp_systolic", "bp_diastolic", "heart_rate", "spo2", "temperature", "weight"]);

// Tests a doctor (or patient) can request; each lab maps them to its own catalog by LOINC.
export const GET = handle(async () => {
  await requireUser("patient", "doctor");
  return ok(STANDARD_CODES.filter((c) => !VITALS.has(c.platformCode)).map((c) => ({ code: c.loinc, name: c.label, unit: c.unit })));
});
