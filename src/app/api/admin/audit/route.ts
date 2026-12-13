import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";

export const GET = handle(async (req: Request) => {
  await requireUser("admin");
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || undefined;
  const q = url.searchParams.get("q") || undefined;
  const logs = await db.auditLog.findMany({
    where: { ...(action ? { action } : {}), ...(q ? { OR: [{ details: { contains: q } }, { resource: { contains: q } }] } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { user: { select: { name: true, role: true } } },
  });
  return ok(logs.map((l) => ({ ...l, userName: l.user?.name ?? "system", userRole: l.user?.role ?? null, user: undefined })));
});
