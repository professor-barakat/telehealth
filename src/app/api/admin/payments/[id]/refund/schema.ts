// Request bodies for admin/payments/[id]/refund (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ amountEgp: z.number().positive(), reason: z.string().trim().min(3).max(300) });

export const bodies = { POST: Body };
