// T-041: the lab's own test price list.
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { requireLabStaff } from "@/server/labs";
import { LabTestBody, upsertLabTest } from "@/server/tenants";

export const GET = handle(async () => {
  const me = await requireLabStaff(await requireUser("lab"));
  return ok(await db.labTest.findMany({ where: { labId: me.labId }, orderBy: [{ active: "desc" }, { name: "asc" }] }));
});

export const PUT = handle(async (req: Request) => {
  const me = await requireLabStaff(await requireUser("lab"));
  if (me.kind !== "manager") throw new ApiError(403, "Only the lab manager can change prices");
  return ok(await upsertLabTest(me.labId, LabTestBody.parse(await req.json()), me.userId));
});
