// Request bodies for doctor/patients/[id] (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";
import { BLOOD_TYPES } from "@/lib/schemas/emr";

export const RecordBody = z.object({
  allergies: z.array(z.string().max(60)).max(30).optional(),
  chronicConditions: z.array(z.string().max(80)).max(30).optional(),
  currentMedications: z.array(z.string().max(80)).max(30).optional(),
  bloodType: z.enum(BLOOD_TYPES).nullable().optional(),
});

export const bodies = { PATCH: RecordBody };
