import { db } from "@/server/db";
import { handle, ok, strArray, clientIp } from "@/server/http";
import { requireDoctor, assertCanAccessPatient } from "@/server/auth";
import { ageFrom } from "@/server/clinical/risk";
import { assessAll } from "@/lib/vitals";
import { audit } from "@/server/audit";
import { updateClinicalRecord } from "@/server/emr";
import { RecordBody } from "./schema";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireDoctor();
  const { id } = await params;
  await assertCanAccessPatient(user, id);
  const p = await db.patientProfile.findUniqueOrThrow({
    where: { id },
    include: {
      user: { select: { name: true, phone: true } },
      observations: { orderBy: { takenAt: "asc" } },
      documents: { orderBy: { uploadedAt: "desc" } },
      imagingStudies: { orderBy: { studyDate: "desc" } },
      appointments: { orderBy: { scheduledAt: "desc" }, include: { soapNotes: { orderBy: { version: "desc" }, take: 1 }, doctor: { include: { user: { select: { name: true } } } } } },
    },
  });
  await audit(user.id, "VIEW", "patients", id);
  return ok({
    id: p.id, name: p.user.name, phone: p.user.phone, age: ageFrom(p.dateOfBirth), gender: p.gender, bloodType: p.bloodType, mrn: p.mrn,
    allergies: strArray(p.allergies), chronicConditions: strArray(p.chronicConditions), currentMedications: strArray(p.currentMedications),
    observations: p.observations,
    alerts: assessAll(p.observations),
    documents: p.documents.map(({ storagePath: _s, ...d }) => d),
    imaging: p.imagingStudies,
    visits: p.appointments.map((a) => ({ id: a.id, date: a.scheduledAt, status: a.status, doctorName: a.doctor.user.name, note: a.soapNotes[0] ?? null })),
  });
});

// T-024: the treating doctor keeps allergies, conditions, regular medicines and blood type current.

export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireDoctor();
  const { id } = await params;
  await assertCanAccessPatient(user, id);
  const body = RecordBody.parse(await req.json());
  const result = await updateClinicalRecord(id, body, { userId: user.id, ip: clientIp(req) });
  return ok(result);
});
