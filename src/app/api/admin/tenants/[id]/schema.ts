// Request bodies for admin/tenants/[id] (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";
import { TenantPatch } from "@/lib/schemas/tenants";

export const Body = TenantPatch.extend({ status: z.enum(["onboarding", "active", "inactive"]).optional() });

export const bodies = { PATCH: Body };
