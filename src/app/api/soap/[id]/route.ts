import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { audit, notify } from "@/server/audit";
import { patientSummary } from "@/server/ai/services";
import { log } from "@/lib/log";

const Icd = z.object({ code: z.string(), description: z.string(), confidence: z.number().optional(), accepted: z.boolean() });
const Body = z.object({
  action: z.enum(["save", "sign", "reject"]),
  subjective: z.string().optional(),
  objective: z.string().optional(),
  assessment: z.string().optional(),
  plan: z.string().optional(),
  icd10: z.array(Icd).optional(),
});

export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireDoctor();
  const { id } = await params;
  const b = Body.parse(await req.json());
  const note = await db.soapNote.findUnique({ where: { id }, include: { appointment: { include: { patient: true } } } });
  if (!note || note.appointment.doctorId !== user.doctorId) throw new ApiError(404, "Not found");
  if (note.status === "signed") throw new ApiError(409, "Signed notes are locked; create an addendum instead");

  const fields = {
    subjective: b.subjective ?? note.subjective,
    objective: b.objective ?? note.objective,
    assessment: b.assessment ?? note.assessment,
    plan: b.plan ?? note.plan,
    icd10: b.icd10 ?? (note.icd10 as object[]),
  };
  if (b.action === "sign" && fields.assessment.includes("[Draft]")) {
    throw new ApiError(422, "Complete the assessment/plan placeholders before signing");
  }

  const edited = ["subjective", "objective", "assessment", "plan"].some(
    (k) => fields[k as "plan"] !== note[k as "plan"]
  );
  const status = b.action === "sign" ? "signed" : b.action === "reject" ? "rejected" : "draft";
  const updated = await db.soapNote.update({
    where: { id },
    data: {
      ...fields, status,
      ...(b.action === "sign" ? { signedBy: user.id, signedAt: new Date() } : {}),
    },
  });
  if (note.aiOutputId && b.action !== "save") {
    await db.aIOutput.update({
      where: { id: note.aiOutputId },
      data: { reviewStatus: b.action === "reject" ? "rejected" : edited ? "edited" : "approved", reviewedBy: user.id, reviewedAt: new Date() },
    });
  }
  await audit(user.id, b.action.toUpperCase(), "soap_notes", id, `v${note.version}`, clientIp(req));

  if (b.action === "sign") {
    await db.appointment.update({ where: { id: note.appointmentId }, data: { status: "completed" } });
    // Patient-friendly Arabic summary is generated only from the SIGNED note.
    const rx = await db.prescription.findMany({ where: { appointmentId: note.appointmentId }, include: { items: true } });
    const rxText = rx.flatMap((r) => r.items.map((i) => `${i.medication} ${i.dosage} — ${i.frequency} لمدة ${i.durationDays} يوم${i.instructions ? ` (${i.instructions})` : ""}`)).join("\n");
    try {
      const { data } = await patientSummary(note.appointment.patientId, note.appointmentId, fields, rxText);
      await db.soapNote.update({ where: { id }, data: { patientSummaryAr: JSON.stringify(data) } });
    } catch (e) {
      log.error("patient summary failed", { err: e }); // signing must not fail because the summary failed
    }
    await notify(note.appointment.patient.userId, "ملخص زيارتك جاهز", "الدكتور وقّع ملاحظات الزيارة. تقدر تقرأ الملخص في السجل الطبي.", "result");
  }
  return ok(updated);
});
