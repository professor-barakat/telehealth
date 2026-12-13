import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { enterResults, getLabOrder } from "@/server/labs";

const Body = z.object({
  results: z.array(z.object({
    itemId: z.string(),
    value: z.number().finite().optional(),
    valueText: z.string().max(500).optional(),
    unit: z.string().max(20).optional(),
  })).min(1),
});

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("lab");
  const { id } = await params;
  await enterResults(user, id, Body.parse(await req.json()).results);
  return ok(await getLabOrder(user, id));
});
