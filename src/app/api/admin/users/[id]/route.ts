import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { setAssignments } from "@/server/clinic";

const Body = z.object({ status: z.enum(["active", "inactive"]).optional(), doctorIds: z.array(z.string()).max(50).optional() });

export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const admin = await requireUser("admin");
  const { id } = await params;
  if (id === admin.id) throw new ApiError(400, "You cannot deactivate yourself");
  const { status, doctorIds } = Body.parse(await req.json());
  if (!status && !doctorIds) throw new ApiError(400, "Nothing to change");
  let assigned: string[] | undefined;
  if (doctorIds) {
    assigned = await setAssignments(id, doctorIds); // T-104
    await audit(admin.id, "UPDATE", "users", id, `assigned doctors → ${assigned.length}`, clientIp(req));
  }
  const u = status ? await db.user.update({ where: { id }, data: { status } }) : await db.user.findUniqueOrThrow({ where: { id } });
  if (status) await audit(admin.id, "UPDATE", "users", id, `status → ${status}`, clientIp(req));
  return ok({ id: u.id, status: u.status, doctorIds: assigned });
});
