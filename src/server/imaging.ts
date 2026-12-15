import "server-only";
// T-087: imaging orders next to lab orders. The treating doctor orders a study, sees safety
// warnings (contrast with poor kidneys, MRI with an implant, radiation in pregnancy), and later links
// the study when it arrives (DICOM import or upload), which marks the order done or reported.
import { db } from "./db";
import { ApiError, strArray } from "./http";
import { audit, notify } from "./audit";
import { assertCanAccessPatient, type CurrentUser } from "./auth";
import { ageFrom } from "./clinical/risk";
import { egfrCkdEpi2021 } from "@/lib/egfr";
import { imagingOrderNumber, imagingSafety, MODALITY_LABEL, patientPrep, type ImagingWarning, type Modality } from "@/lib/imaging";
import type { Prisma } from "@/generated/prisma/client";

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002";

export interface ImagingOrderInput {
  patientId: string;
  modality: Modality;
  bodyPart: string;
  clinicalQuestion: string;
  urgency?: "routine" | "urgent";
  contrast?: boolean;
  appointmentId?: string;
}

/** Works out the warnings for an order from the patient's record. */
export async function imagingWarnings(patientId: string, modality: Modality, contrast: boolean): Promise<ImagingWarning[]> {
  const p = await db.patientProfile.findUniqueOrThrow({ where: { id: patientId } });
  const age = ageFrom(p.dateOfBirth);
  const creat = await db.observation.findFirst({ where: { patientId, code: "creatinine", takenAt: { gte: new Date(Date.now() - 180 * 86400_000) } }, orderBy: { takenAt: "desc" } });
  const egfr = creat && (p.gender === "male" || p.gender === "female") ? egfrCkdEpi2021(creat.value, age, p.gender) : null;
  return imagingSafety({
    modality, contrast, egfr, gender: p.gender, ageYears: age,
    allergies: strArray(p.allergies), conditions: strArray(p.chronicConditions), medications: strArray(p.currentMedications),
  });
}

export async function createImagingOrder(user: CurrentUser, input: ImagingOrderInput) {
  if (user.role !== "doctor" || !user.doctorId) throw new ApiError(403, "Only doctors can order imaging");
  await assertCanAccessPatient(user, input.patientId);
  const contrast = !!input.contrast && (input.modality === "CT" || input.modality === "MR");
  const warnings = await imagingWarnings(input.patientId, input.modality, contrast);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const order = await db.imagingOrder.create({
        data: {
          number: imagingOrderNumber((await db.imagingOrder.count()) + 1 + attempt),
          patientId: input.patientId, doctorId: user.doctorId, appointmentId: input.appointmentId,
          modality: input.modality, bodyPart: input.bodyPart.trim(), clinicalQuestion: input.clinicalQuestion.trim(),
          urgency: input.urgency ?? "routine", contrast,
          safetyWarnings: warnings as unknown as Prisma.InputJsonValue,
        },
        include: { patient: { select: { userId: true } } },
      });
      await audit(user.id, "CREATE", "imaging_orders", order.id, `${order.modality} ${order.bodyPart}${contrast ? " with contrast" : ""}`);
      await notify(order.patient.userId, "طلب أشعة جديد", `الدكتور طلب ${MODALITY_LABEL[input.modality].ar} (${order.bodyPart}). رقم الطلب ${order.number}.`, "result");
      return { order, warnings };
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new ApiError(503, "Could not create the order, please try again");
}

const include = { doctor: { include: { user: { select: { name: true } } } }, study: { select: { id: true, modality: true, description: true, studyDate: true, viewerUrl: true, reportText: true } } } as const;

export async function listImagingOrders(user: CurrentUser, filter: { patientId?: string; status?: string } = {}) {
  let where: Prisma.ImagingOrderWhereInput;
  if (user.role === "patient") where = { patientId: user.patientId! };
  else if (user.role === "doctor") {
    if (filter.patientId) { await assertCanAccessPatient(user, filter.patientId); where = { patientId: filter.patientId }; }
    else where = { doctorId: user.doctorId! };
  } else throw new ApiError(403, "Forbidden");
  if (filter.status) where = { ...where, status: filter.status };
  const rows = await db.imagingOrder.findMany({ where, include, orderBy: { createdAt: "desc" }, take: 200 });
  return rows.map((o) => ({
    id: o.id, number: o.number, patientId: o.patientId, modality: o.modality, bodyPart: o.bodyPart, clinicalQuestion: o.clinicalQuestion,
    urgency: o.urgency, contrast: o.contrast, status: o.status, createdAt: o.createdAt, cancelReason: o.cancelReason,
    doctorName: o.doctor.user.name, study: o.study,
    // The doctor sees the safety warnings; the patient gets plain preparation notes instead.
    warnings: user.role === "doctor" ? (o.safetyWarnings as unknown as ImagingWarning[]) : [],
    prep: user.role === "patient" ? patientPrep(o.modality as Modality, o.contrast) : [],
  }));
}

async function loadForChange(user: CurrentUser, id: string) {
  const o = await db.imagingOrder.findUnique({ where: { id } });
  if (!o) throw new ApiError(404, "Not found");
  if (user.role !== "doctor" || o.doctorId !== user.doctorId) throw new ApiError(403, "Only the ordering doctor can change this order");
  return o;
}

export async function cancelImagingOrder(user: CurrentUser, id: string, reason: string) {
  const o = await loadForChange(user, id);
  if (o.status !== "requested") throw new ApiError(409, "Only an order that is not done yet can be cancelled");
  const updated = await db.imagingOrder.update({ where: { id }, data: { status: "cancelled", cancelReason: reason } });
  await audit(user.id, "CANCEL", "imaging_orders", id, reason);
  return updated;
}

/** Links an arrived study to the order: done, or reported when the study carries a report. */
export async function linkImagingStudy(user: CurrentUser, id: string, studyId: string) {
  const o = await loadForChange(user, id);
  if (o.status === "cancelled") throw new ApiError(409, "This order was cancelled");
  const study = await db.imagingStudy.findUnique({ where: { id: studyId }, include: { imagingOrder: { select: { id: true } } } });
  if (!study || study.patientId !== o.patientId) throw new ApiError(400, "That study is not this patient's");
  if (study.imagingOrder && study.imagingOrder.id !== id) throw new ApiError(409, "That study is already linked to another order");
  const updated = await db.imagingOrder.update({ where: { id }, data: { studyId, status: study.reportText ? "reported" : "done" } });
  await audit(user.id, "UPDATE", "imaging_orders", id, `linked study ${studyId}`);
  return updated;
}
