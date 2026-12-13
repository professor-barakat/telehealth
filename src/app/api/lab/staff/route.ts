import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { requireLabStaff } from "@/server/labs";

// The lab's own staff (for the desk to assign collectors) and who is signed in.
export const GET = handle(async () => {
  const user = await requireUser("lab");
  const me = await requireLabStaff(user);
  const lab = await db.hospital.findUnique({ where: { id: me.labId }, include: { labSettings: true } });
  const staff = await db.labStaff.findMany({ where: { labId: me.labId, active: true }, include: { user: { select: { name: true } } } });
  return ok({
    me: { kind: me.kind, staffId: me.staffId },
    lab: { id: lab!.id, name: lab!.name, nameAr: lab!.nameAr, settings: lab!.labSettings },
    staff: staff.map((s) => ({ id: s.id, name: s.user.name, kind: s.kind })),
  });
});
