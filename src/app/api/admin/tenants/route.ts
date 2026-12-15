// T-115: organizations on the platform (hospitals, imaging centers, labs) with their onboarding checklist.
import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { listTenants } from "@/server/tenants";
import { Body } from "./schema";

export const GET = handle(async () => {
  await requireUser("admin");
  return ok(await listTenants());
});

// New organizations start in "onboarding" and can't be booked until they go live.
export const POST = handle(async (req: Request) => {
  const admin = await requireUser("admin");
  const data = Body.parse(await req.json());
  const h = await db.hospital.create({ data: { ...data, status: "onboarding" } });
  await audit(admin.id, "tenant.create", "Hospital", h.id, `${data.type}: ${data.name}`);
  return ok(h, { status: 201 });
});
