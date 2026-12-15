// Request bodies for patient/profile (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  phone: z.string().max(30).optional(),
  allergies: z.array(z.string().max(60)).max(30).optional(),
  chronicConditions: z.array(z.string().max(80)).max(30).optional(),
  currentMedications: z.array(z.string().max(80)).max(30).optional(),
  consentTranscription: z.boolean().optional(),
  consentAiProcessing: z.boolean().optional(),
});

export const bodies = { PATCH: Body };
