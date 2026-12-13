import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { createWebhook, listWebhooks } from "@/server/partners";

export const GET = handle(async () => {
  await requireUser("admin");
  return ok(await listWebhooks());
});

export const POST = handle(async (req: Request) => {
  const admin = await requireUser("admin");
  const body = await req.json();
  return ok(await createWebhook(admin.id, String(body.hospitalId ?? ""), body), { status: 201 });
});
