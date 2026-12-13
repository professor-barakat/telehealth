import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { disableWebhook, rotateWebhookSecret } from "@/server/partners";

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const admin = await requireUser("admin");
  return ok(await disableWebhook(admin.id, (await ctx.params).id));
});

// T-131: issue a new signing secret
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const admin = await requireUser("admin");
  return ok(await rotateWebhookSecret(admin.id, (await ctx.params).id));
});
