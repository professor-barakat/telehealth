import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser, assertCanAccessPatient } from "@/server/auth";
import { audit } from "@/server/audit";
import { VITAL_BY_CODE, assessAll } from "@/lib/vitals";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await params;
  await assertCanAccessPatient(user, id);
  const obs = await db.observation.findMany({ where: { patientId: id }, orderBy: { takenAt: "asc" } });
  return ok({ observations: obs, alerts: assessAll(obs) });
});

const Body = z.object({
  code: z.string().refine((c) => !!VITAL_BY_CODE[c], "Unknown measurement"),
  value: z.number().finite(),
  takenAt: z.string().optional(),
});

// Patients can log home readings (BP, glucose…); doctors can record in-visit readings (auto-verified).
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await params;
  await assertCanAccessPatient(user, id);
  const b = Body.parse(await req.json());
  const def = VITAL_BY_CODE[b.code];
  const takenAt = b.takenAt ? new Date(b.takenAt) : new Date();
  if (takenAt.getTime() > Date.now() + 5 * 60_000) throw new ApiError(400, "Reading time is in the future");
  const o = await db.observation.create({
    data: {
      patientId: id, code: b.code, label: def.label, value: b.value, unit: def.unit, takenAt,
      source: user.role === "patient" ? "patient" : "platform",
      verified: user.role === "doctor", verifiedBy: user.role === "doctor" ? user.id : null,
    },
  });
  await audit(user.id, "CREATE", "observations", o.id, `${def.label} ${b.value}`);
  return ok(o, { status: 201 });
});
