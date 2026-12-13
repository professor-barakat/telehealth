import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser, assertCanAccessPatient } from "@/server/auth";
import { verifyQrSvg, verifyUrl } from "@/server/erx";

// T-055: one prescription, for the printable copy.
export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await params;
  const rx = await db.prescription.findUnique({
    where: { id },
    include: { items: { orderBy: { id: "asc" } }, doctor: { include: { user: { select: { name: true } } } }, patient: { include: { user: { select: { name: true } } } } },
  });
  if (!rx) throw new ApiError(404, "Not found");
  await assertCanAccessPatient(user, rx.patientId);
  const link = rx.number && rx.signature ? verifyUrl(rx.number, rx.signature) : null;
  return ok({
    id: rx.id, number: rx.number, status: rx.status, issuedAt: rx.createdAt, signedAt: rx.signedAt, notes: rx.notes,
    doctor: { name: rx.doctor.user.name, specialty: rx.doctor.specialty, licenseNumber: rx.doctor.licenseNumber },
    patient: { name: rx.patient.user.name, dateOfBirth: rx.patient.dateOfBirth },
    items: rx.items, verifyUrl: link, verifyQrSvg: link ? await verifyQrSvg(link) : null,
  });
});
