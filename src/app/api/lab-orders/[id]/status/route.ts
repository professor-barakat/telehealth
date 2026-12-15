import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { advanceLabOrder, getLabOrder } from "@/server/labs";
import { Body } from "./schema";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("lab");
  const { id } = await params;
  const b = Body.parse(await req.json());
  await advanceLabOrder(user, id, b.to, b.note);
  return ok(await getLabOrder(user, id));
});
