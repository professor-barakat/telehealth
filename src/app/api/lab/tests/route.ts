// T-041: the lab's own test price list.
import { withTenant } from "@/server/tenant-db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { requireLabStaff } from "@/server/labs";
import { upsertLabTest } from "@/server/tenants";
import { LabTestBody } from "@/lib/schemas/tenants";
import { priceListCsv } from "@/lib/price-list";

export const GET = handle(async (req: Request) => {
  const me = await requireLabStaff(await requireUser("lab"));
  const tests = await withTenant(me.labId, (tx) => tx.labTest.findMany({ where: { labId: me.labId }, orderBy: [{ active: "desc" }, { name: "asc" }] }));
  // ?format=csv: the list as a file the manager can edit in Excel and upload again
  if (new URL(req.url).searchParams.get("format") === "csv") {
    return new Response(priceListCsv(tests), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="price-list.csv"', "cache-control": "no-store" } });
  }
  return ok(tests);
});

export const PUT = handle(async (req: Request) => {
  const me = await requireLabStaff(await requireUser("lab"));
  if (me.kind !== "manager") throw new ApiError(403, "Only the lab manager can change prices");
  return ok(await upsertLabTest(me.labId, LabTestBody.parse(await req.json()), me.userId));
});
