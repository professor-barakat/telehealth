import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";

const Body = z.object({ status: z.enum(["active", "inactive"]) });

export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const admin = await requireUser("admin");
  const { id } = await params;
  if (id === admin.id) throw new ApiError(400, "You cannot deactivate yourself");
  const { status } = Body.parse(await req.json());
  const u = await db.user.update({ where: { id }, data: { status } });
  await audit(admin.id, "UPDATE", "users", id, `status → ${status}`, clientIp(req));
  return ok({ id: u.id, status: u.status });
});
