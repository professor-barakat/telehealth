import { db } from "@/server/db";
import { withTenant } from "@/server/tenant-db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { requireLabStaff } from "@/server/labs";
import { addLabStaff } from "@/server/tenants";
import { StaffBody } from "@/lib/schemas/tenants";

// The lab's own staff (for the desk to assign collectors) and who is signed in.
export const GET = handle(async () => {
  const user = await requireUser("lab");
  const me = await requireLabStaff(user);
  const lab = await db.hospital.findUnique({ where: { id: me.labId }, include: { labSettings: true } });
  const staff = await withTenant(me.labId, (tx) => tx.labStaff.findMany({ where: { labId: me.labId, active: true }, include: { user: { select: { name: true } } } }));
  return ok({
    me: { kind: me.kind, staffId: me.staffId },
    lab: { id: lab!.id, name: lab!.name, nameAr: lab!.nameAr, settings: lab!.labSettings },
    staff: staff.map((s) => ({ id: s.id, name: s.user.name, kind: s.kind })),
  });
});

// T-041: the lab manager adds technicians and collectors.
export const POST = handle(async (req: Request) => {
  const user = await requireUser("lab");
  const me = await requireLabStaff(user);
  if (me.kind !== "manager") throw new ApiError(403, "Only the lab manager can add staff");
  return ok(await addLabStaff(me.labId, StaffBody.parse(await req.json()), user.id), { status: 201 });
});
