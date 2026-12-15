// Request bodies for auth/totp/disable (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ password: z.string().min(1), code: z.string().regex(/^\d{6}$/) });

export const bodies = { POST: Body };
