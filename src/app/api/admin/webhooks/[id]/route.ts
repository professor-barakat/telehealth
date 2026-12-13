import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { disableWebhook } from "@/server/partners";

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const admin = await requireUser("admin");
  return ok(await disableWebhook(admin.id, (await ctx.params).id));
});
