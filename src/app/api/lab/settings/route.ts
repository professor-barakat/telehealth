// T-041: the lab manager keeps the lab's hours, address and home-visit rules.
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { requireLabStaff } from "@/server/labs";
import { saveLabSettings } from "@/server/tenants";
import { LabSettingsBody } from "@/lib/schemas/tenants";

export const GET = handle(async () => {
  const me = await requireLabStaff(await requireUser("lab"));
  return ok(await db.labSettings.findUnique({ where: { labId: me.labId } }));
});

export const PUT = handle(async (req: Request) => {
  const me = await requireLabStaff(await requireUser("lab"));
  if (me.kind !== "manager") throw new ApiError(403, "Only the lab manager can change settings");
  return ok(await saveLabSettings(me.labId, LabSettingsBody.parse(await req.json()), me.userId));
});
