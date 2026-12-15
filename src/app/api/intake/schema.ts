// Request bodies for intake (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  appointmentId: z.string(),
  rawText: z.string().min(3).max(5000),
  structuredComplaint: z.string().max(5000).optional(),
  inputMode: z.enum(["text", "voice"]).default("text"),
});

export const bodies = { POST: Body };
