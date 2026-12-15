// Request bodies for doctor/schedule (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const Window = z.object({ dayOfWeek: z.number().int().min(0).max(6), startTime: time, endTime: time, slotMinutes: z.number().int().refine((n) => [10, 15, 20, 30, 45, 60].includes(n)) });
export const Put = z.object({ availability: z.array(Window).max(28) });
export const Patch = z.object({ bio: z.string().max(1000).optional(), yearsOfExperience: z.number().int().min(0).max(70).optional(), consultationFee: z.number().int().min(0).max(100000).optional() });

export const bodies = { PUT: Put, PATCH: Patch };
