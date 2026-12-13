import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { structureIntake } from "@/server/ai/services";

const Body = z.object({ appointmentId: z.string(), rawText: z.string().min(3).max(5000) });

export const POST = handle(async (req: Request) => {
  const user = await requirePatient();
  const b = Body.parse(await req.json());
  const p = await db.patientProfile.findUniqueOrThrow({ where: { id: user.patientId } });
  if (!p.consentAiProcessing) throw new ApiError(403, "AI processing consent is off");
  const { data, output } = await structureIntake(user.patientId, b.appointmentId, b.rawText);
  return ok({ ...data, aiOutputId: output.id, provider: output.provider });
});
