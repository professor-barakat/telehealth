import { z } from "zod";
import { db } from "@/server/db";
import { requireUser } from "@/server/auth";
import { handle, ok } from "@/server/http";
import { audit } from "@/server/audit";

const Body = z.object({ status: z.enum(["resolved", "discarded", "pending"]) });

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("admin");
  const { id } = await ctx.params;
  const { status } = Body.parse(await req.json());
  const item = await db.quarantineItem.update({ where: { id }, data: { status, resolvedBy: status === "pending" ? null : user.id } });
  await audit(user.id, `quarantine.${status}`, "QuarantineItem", id);
  return ok({ item });
});
