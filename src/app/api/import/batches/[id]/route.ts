import { db } from "@/server/db";
import { requireUser } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/http";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser("admin");
  const { id } = await ctx.params;
  const batch = await db.importBatch.findUnique({ where: { id }, include: { hospital: true } });
  if (!batch) throw new ApiError(404, "batch not found");
  return ok({ batch });
});
