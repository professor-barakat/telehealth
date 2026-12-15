// Request bodies for prescriptions (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Item = z.object({
  medication: z.string().min(2),
  dosage: z.string().min(1),
  frequency: z.string().min(1),
  timesPerDay: z.number().int().min(1).max(6),
  durationDays: z.number().int().min(1).max(365),
  instructions: z.string().optional(),
});
export const Body = z.object({
  patientId: z.string(),
  appointmentId: z.string().optional(),
  items: z.array(Item).min(1).max(20),
  notes: z.string().optional(),
  overrideReason: z.string().min(10).optional(),
});

export const bodies = { POST: Body };
