import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { advanceLabOrder, getLabOrder } from "@/server/labs";

const Body = z.object({ to: z.enum(["on_the_way", "sample_collected", "processing"]), note: z.string().max(300).optional() });

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("lab");
  const { id } = await params;
  const b = Body.parse(await req.json());
  await advanceLabOrder(user, id, b.to, b.note);
  return ok(await getLabOrder(user, id));
});
