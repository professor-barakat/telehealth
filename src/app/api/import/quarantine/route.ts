import { db } from "@/server/db";
import { requireUser } from "@/server/auth";
import { handle, ok } from "@/server/http";

export const GET = handle(async (req: Request) => {
  await requireUser("admin");
  const sp = new URL(req.url).searchParams;
  const items = await db.quarantineItem.findMany({
    where: { status: sp.get("status") ?? "pending", ...(sp.get("batchId") ? { batchId: sp.get("batchId")! } : {}) },
    orderBy: { createdAt: "desc" },
    take: 500,
    include: { batch: { select: { id: true, fileName: true, sourceType: true, hospital: { select: { name: true } } } } },
  });
  return ok({ items });
});
