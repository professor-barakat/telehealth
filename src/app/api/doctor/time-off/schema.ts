// Request bodies for doctor/time-off (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fromTime: z.string().regex(/^\d{2}:\d{2}$/).default("00:00"),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toTime: z.string().regex(/^\d{2}:\d{2}$/).default("23:59"),
  reason: z.string().max(200).optional(),
});

export const bodies = { POST: Body };
