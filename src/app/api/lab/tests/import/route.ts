// T-041: upload the whole price list as a CSV file. apply=false shows what would change; apply=true saves it.
import { z } from "zod";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { requireLabStaff } from "@/server/labs";
import { importPriceList } from "@/server/tenants";

const Body = z.object({ csv: z.string().min(1).max(500_000), apply: z.boolean().default(false) });

export const POST = handle(async (req: Request) => {
  const me = await requireLabStaff(await requireUser("lab"));
  if (me.kind !== "manager") throw new ApiError(403, "Only the lab manager can change prices");
  const b = Body.parse(await req.json());
  return ok(await importPriceList(me.labId, b.csv, me.userId, b.apply));
});
