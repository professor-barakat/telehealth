// T-105: does every row of the imported file have an outcome, and do the stored values match it?
import { requireUser } from "@/server/auth";
import { handle, ok } from "@/server/http";
import { reconcileBatch, reconcileCsv } from "@/server/migration/reconcile";

export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser("admin");
  const { id } = await ctx.params;
  const r = await reconcileBatch(id);
  if (new URL(req.url).searchParams.get("format") === "csv") {
    return new Response(reconcileCsv(r), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="reconcile-${id}.csv"` } });
  }
  return ok(r);
});
