import { db } from "@/server/db";
import { requireUser } from "@/server/auth";
import { handle, ok } from "@/server/http";

export const GET = handle(async (req: Request) => {
  await requireUser("admin");
  const hospitalId = new URL(req.url).searchParams.get("hospitalId") ?? undefined;
  const batches = await db.importBatch.findMany({
    where: hospitalId ? { hospitalId } : undefined,
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, sourceType: true, fileName: true, status: true, counts: true, createdAt: true, committedAt: true, rolledBackAt: true,
      hospital: { select: { id: true, name: true, type: true } },
      _count: { select: { quarantine: { where: { status: "pending" } } } },
    },
  });
  return ok({ batches });
});
