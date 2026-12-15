// Request bodies for admin/tenants/[id]/staff (T-137). The route parses with these; scripts/openapi.ts documents them.
import { StaffBody } from "@/lib/schemas/tenants";

export const bodies = { POST: StaffBody };
