import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { createApiKey, listApiKeys } from "@/server/partners";

export const GET = handle(async () => {
  await requireUser("admin");
  return ok(await listApiKeys());
});

export const POST = handle(async (req: Request) => {
  const admin = await requireUser("admin");
  const body = await req.json();
  return ok(await createApiKey(admin.id, body), { status: 201 });
});
