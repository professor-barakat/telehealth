import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";

export const GET = handle(async () => {
  const user = await requireUser();
  return ok(await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20 }));
});

export const POST = handle(async () => {
  const user = await requireUser();
  await db.notification.updateMany({ where: { userId: user.id, read: false }, data: { read: true } });
  return ok({ ok: true });
});
