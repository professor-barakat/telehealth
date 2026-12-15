// Request bodies for admin/users (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  name: z.string().min(3), email: z.string().email(), password: z.string().min(8),
  role: z.enum(["doctor", "admin", "nurse", "receptionist"]),
  doctorIds: z.array(z.string()).max(50).optional(), // T-104: who a nurse or receptionist works for
  specialty: z.string().optional(), licenseNumber: z.string().optional(),
});

export const bodies = { POST: Body };
