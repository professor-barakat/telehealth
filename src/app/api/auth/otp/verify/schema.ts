// Request bodies for auth/otp/verify (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ email: z.string().email(), code: z.string().regex(/^\d{6}$/) });

export const bodies = { POST: Body };
