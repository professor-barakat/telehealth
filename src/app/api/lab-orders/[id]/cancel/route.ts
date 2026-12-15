import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { cancelLabOrder, getLabOrder } from "@/server/labs";
import { Body } from "./schema";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor", "lab");
  const { id } = await params;
  const { reason } = Body.parse(await req.json());
  await cancelLabOrder(user, id, reason);
  return ok(await getLabOrder(user, id));
});
