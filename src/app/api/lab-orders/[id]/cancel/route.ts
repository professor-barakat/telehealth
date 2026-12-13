import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { cancelLabOrder, getLabOrder } from "@/server/labs";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor", "lab");
  const { id } = await params;
  const { reason } = z.object({ reason: z.string().min(2).max(300) }).parse(await req.json());
  await cancelLabOrder(user, id, reason);
  return ok(await getLabOrder(user, id));
});
