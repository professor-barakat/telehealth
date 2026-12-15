// T-167: the monthly hospital report as JSON (the page prints it to PDF) or as an Excel workbook.
import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { monthlyReport, monthlyReportXlsx } from "@/server/reports/monthly";
import { clinicToday } from "@/lib/time";

const Query = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(), format: z.enum(["json", "xlsx"]).default("json") });

export const GET = handle(async (req: Request) => {
  const user = await requireUser("admin");
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const month = q.month ?? clinicToday().slice(0, 7);
  const report = await monthlyReport(month);
  if (q.format === "xlsx") {
    await audit(user.id, "EXPORT", "reports", month, "monthly report xlsx");
    const body = monthlyReportXlsx(report);
    return new Response(body as unknown as BodyInit, {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="monthly-report-${month}.xlsx"`,
        "cache-control": "no-store",
      },
    });
  }
  return ok(report);
});
