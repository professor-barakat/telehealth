import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { getLabOrder } from "@/server/labs";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor", "lab");
  return ok(await getLabOrder(user, (await params).id));
});
