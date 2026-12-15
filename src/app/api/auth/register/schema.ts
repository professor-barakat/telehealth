// Request bodies for auth/register (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  name: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(8),
  phone: z.string().optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  gender: z.enum(["male", "female"]),
  allergies: z.array(z.string()).default([]),
  consentTelehealth: z.literal(true),
  consentAiProcessing: z.boolean(),
});

export const bodies = { POST: Body };
