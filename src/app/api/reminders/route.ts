import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requirePatient } from "@/server/auth";

export const GET = handle(async () => {
  const user = await requirePatient();
  const from = new Date(Date.now() - 6 * 3600_000); // include doses due in the last 6h that weren't ticked
  return ok(
    await db.reminder.findMany({
      where: { patientId: user.patientId, dueAt: { gte: from }, done: false },
      orderBy: { dueAt: "asc" },
      take: 30,
    })
  );
});
