// T-103: platform KPIs for a date range. Add format=csv for the time series as a spreadsheet.
import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { platformKpis } from "@/server/analytics";
import { seriesCsv } from "@/lib/analytics";
import { clinicToday } from "@/lib/time";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Query = z.object({ from: day.optional(), to: day.optional(), by: z.enum(["day", "week"]).default("day"), format: z.enum(["json", "csv"]).default("json") });

export const GET = handle(async (req: Request) => {
  await requireUser("admin");
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const to = q.to ?? clinicToday();
  const from = q.from ?? new Date(new Date(to + "T12:00:00Z").getTime() - 29 * 864e5).toISOString().slice(0, 10);
  const k = await platformKpis(from, to, q.by);
  if (q.format === "csv") {
    return new Response(seriesCsv(k.appointments, k.revenue), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="kpis-${from}-to-${to}.csv"` },
    });
  }
  return ok(k);
});
