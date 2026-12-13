import { handle, ok } from "@/server/http";
import { requireApiKey, createWebhook, listWebhooks } from "@/server/partners";

// Partner-managed webhooks: a key with webhooks:manage sees and adds endpoints for its own hospital only.
export const GET = handle(async (req: Request) => {
  const p = await requireApiKey(req, "webhooks:manage");
  return ok(await listWebhooks(p.hospitalId));
});

export const POST = handle(async (req: Request) => {
  const p = await requireApiKey(req, "webhooks:manage");
  return ok(await createWebhook(p.createdById, p.hospitalId, await req.json()), { status: 201 });
});
