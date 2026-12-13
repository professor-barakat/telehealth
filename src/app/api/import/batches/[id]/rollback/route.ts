import { requireUser } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/http";
import { rollbackBatch } from "@/server/migration/pipeline";

export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("admin");
  const { id } = await ctx.params;
  try {
    return ok(await rollbackBatch(id, user.id));
  } catch (e) {
    throw new ApiError(409, (e as Error).message);
  }
});
