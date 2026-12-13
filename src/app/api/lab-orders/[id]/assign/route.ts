import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { assignCollector, getLabOrder } from "@/server/labs";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("lab");
  const { id } = await params;
  const { collectorId } = z.object({ collectorId: z.string() }).parse(await req.json());
  await assignCollector(user, id, collectorId);
  return ok(await getLabOrder(user, id));
});
