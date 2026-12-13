import { z } from "zod";
import { db } from "@/server/db";
import { requireUser } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/http";
import { audit } from "@/server/audit";
import { STANDARD_CODES, byLoinc } from "@/lib/migration/codes";

export const GET = handle(async (req: Request) => {
  await requireUser("admin");
  const hospitalId = new URL(req.url).searchParams.get("hospitalId");
  if (!hospitalId) throw new ApiError(400, "hospitalId required");
  const mappings = await db.codeMapping.findMany({ where: { hospitalId }, orderBy: { localCode: "asc" } });
  return ok({ mappings, standardCodes: STANDARD_CODES });
});

const Body = z.object({
  hospitalId: z.string().min(1),
  items: z.array(z.object({ localCode: z.string().trim().min(1), loinc: z.string().trim().min(3) })).min(1),
});

// Saves "this hospital's code X means LOINC Y", reused by every later import from the same hospital.
export const POST = handle(async (req: Request) => {
  const user = await requireUser("admin");
  const { hospitalId, items } = Body.parse(await req.json());
  for (const it of items) {
    const std = byLoinc(it.loinc);
    if (!std) throw new ApiError(400, `LOINC ${it.loinc} مش في القايمة المدعومة`);
    await db.codeMapping.upsert({
      where: { hospitalId_localCode: { hospitalId, localCode: it.localCode } },
      create: { hospitalId, localCode: it.localCode, standardSystem: "LOINC", standardCode: std.loinc, platformCode: std.platformCode, label: std.label, unit: std.unit },
      update: { standardCode: std.loinc, platformCode: std.platformCode, label: std.label, unit: std.unit },
    });
  }
  await audit(user.id, "import.code_mapping", "Hospital", hospitalId, items.map((i) => `${i.localCode}->${i.loinc}`).join(", "));
  return ok({ saved: items.length });
});
