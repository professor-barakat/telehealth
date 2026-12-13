import { handle, ok } from "@/server/http";
import { requireApiKey, disableWebhook, rotateWebhookSecret } from "@/server/partners";

export const DELETE = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const p = await requireApiKey(req, "webhooks:manage");
  return ok(await disableWebhook(p.createdById, (await ctx.params).id, p.hospitalId));
});

// T-131: issue a new signing secret
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const p = await requireApiKey(req, "webhooks:manage");
  return ok(await rotateWebhookSecret(p.createdById, (await ctx.params).id, p.hospitalId));
});
