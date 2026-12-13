// T-115: organizations on the platform (hospitals, imaging centers, labs) with their onboarding checklist.
import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { listTenants } from "@/server/tenants";

export const GET = handle(async () => {
  await requireUser("admin");
  return ok(await listTenants());
});

const Body = z.object({
  name: z.string().trim().min(2),
  nameAr: z.string().trim().optional(),
  type: z.enum(["hospital", "radiology_center", "lab"]),
  city: z.string().trim().min(2),
});

// New organizations start in "onboarding" and can't be booked until they go live.
export const POST = handle(async (req: Request) => {
  const admin = await requireUser("admin");
  const data = Body.parse(await req.json());
  const h = await db.hospital.create({ data: { ...data, status: "onboarding" } });
  await audit(admin.id, "tenant.create", "Hospital", h.id, `${data.type}: ${data.name}`);
  return ok(h, { status: 201 });
});
