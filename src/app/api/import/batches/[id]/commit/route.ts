import { z } from "zod";
import { requireUser } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/http";
import { commitBatch } from "@/server/migration/pipeline";

const Decision = z.discriminatedUnion("action", [
  z.object({ action: z.literal("new") }),
  z.object({ action: z.literal("merge"), patientId: z.string().min(1) }),
  z.object({ action: z.literal("skip") }),
]);
const Body = z.object({ decisions: z.record(z.string(), Decision).default({}) });

// Step 6: write the approved batch in one transaction.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("admin");
  const { id } = await ctx.params;
  const { decisions } = Body.parse(await req.json().catch(() => ({})));
  const byIndex = Object.fromEntries(Object.entries(decisions).map(([k, v]) => [Number(k), v]));
  try {
    return ok(await commitBatch(id, byIndex, user.id));
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(409, (e as Error).message);
  }
});
