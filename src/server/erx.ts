import "server-only";
import { timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import { newRxNumber, signRx, rxSignatureMatches, verifyCode } from "@/lib/erx-sign";
export { newRxNumber, signRx, verifyCode, canonical, type RxContent } from "@/lib/erx-sign";
import { db } from "./db";
import { ApiError } from "./http";

/**
 * T-055: e-prescription signing and verification.
 * The doctor's submit is the signature: the server seals the issued content (number, patient,
 * doctor, time and every item) with an HMAC. Nothing in a prescription can be edited later; it
 * can only be cancelled, and the verify page then shows it as cancelled.
 * Anyone holding the paper can check it at /rx/<number>?c=<code> without signing in. The code is
 * the first 16 hex characters of the signature, so numbers cannot be guessed and browsed.
 */
/** Signs a prescription that was just created. Throws if it was already signed. */
export async function sealPrescription(id: string) {
  const rx = await db.prescription.findUniqueOrThrow({ where: { id }, include: { items: { orderBy: { id: "asc" } } } });
  if (rx.signature) throw new ApiError(409, "Prescription is already signed");
  const number = newRxNumber(rx.createdAt);
  const signature = signRx({ number, patientId: rx.patientId, doctorId: rx.doctorId, issuedAt: rx.createdAt.toISOString(), items: rx.items });
  return db.prescription.update({ where: { id }, data: { number, signature, signedAt: new Date() } });
}

/** Public check. Returns only what a pharmacist or lab needs to trust the paper. */
export async function verifyPrescription(number: string, code: string) {
  const rx = await db.prescription.findUnique({
    where: { number },
    include: { items: { orderBy: { id: "asc" } }, doctor: { include: { user: { select: { name: true } } } }, patient: { include: { user: { select: { name: true } } } } },
  });
  if (!rx?.signature || code.length !== 16 || !timingSafeEqual(Buffer.from(verifyCode(rx.signature)), Buffer.from(code))) return { valid: false as const };
  const intact = rxSignatureMatches({ number: rx.number!, patientId: rx.patientId, doctorId: rx.doctorId, issuedAt: rx.createdAt.toISOString(), items: rx.items }, rx.signature);
  const initials = rx.patient.user.name.split(/\s+/).map((w) => w[0]).join(".");
  return {
    valid: intact,
    tampered: !intact,
    status: rx.status,
    cancelledAt: rx.cancelledAt,
    number: rx.number,
    issuedAt: rx.createdAt,
    doctor: { name: rx.doctor.user.name, specialty: rx.doctor.specialty, licenseNumber: rx.doctor.licenseNumber },
    patientInitials: initials,
    items: rx.items.map((i) => ({ medication: i.medication, dosage: i.dosage, frequency: i.frequency, durationDays: i.durationDays })),
  };
}

export function verifyUrl(number: string, signature: string): string {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return `${base}/rx/${encodeURIComponent(number)}?c=${verifyCode(signature)}`;
}

/** The verify link as a QR code (SVG), printed on the prescription so a pharmacist can scan it. */
export function verifyQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 1 });
}
