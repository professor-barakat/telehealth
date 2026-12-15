import { handle, ok } from "@/server/http";
import { requireUser, assertCanAccessPatient } from "@/server/auth";
import { imagingWarnings } from "@/server/imaging";
import { Body } from "./schema";

// Shows the doctor the safety warnings before the order is placed.

export const POST = handle(async (req: Request) => {
  const user = await requireUser("doctor");
  const b = Body.parse(await req.json());
  await assertCanAccessPatient(user, b.patientId);
  const contrast = !!b.contrast && (b.modality === "CT" || b.modality === "MR");
  return ok({ warnings: await imagingWarnings(b.patientId, b.modality, contrast) });
});
