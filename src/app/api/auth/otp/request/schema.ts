// Request bodies for auth/otp/request (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ email: z.string().email() });

export const bodies = { POST: Body };
