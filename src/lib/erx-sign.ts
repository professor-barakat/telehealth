// T-055: pure signing helpers, shared by the server and the seed script.
import { createHmac, randomBytes } from "node:crypto";

function secret(): string {
  const s = process.env.RX_SIGNING_SECRET ?? process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("RX_SIGNING_SECRET must be set (32+ chars) in production");
  return "dev-only-insecure-rx-signing-secret-change-me!!";
}

const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I, easy to read out
export function newRxNumber(now = new Date()): string {
  const r = randomBytes(8);
  return `RX-${now.getUTCFullYear()}-${[...r].map((b) => B32[b % 32]).join("")}`;
}

export interface RxContent {
  number: string; patientId: string; doctorId: string; issuedAt: string;
  items: { medication: string; dosage: string; frequency: string; timesPerDay: number; durationDays: number; instructions?: string | null }[];
}

export function canonical(c: RxContent): string {
  return JSON.stringify({
    number: c.number, patientId: c.patientId, doctorId: c.doctorId, issuedAt: c.issuedAt,
    items: c.items.map((i) => [i.medication, i.dosage, i.frequency, i.timesPerDay, i.durationDays, i.instructions ?? ""]),
  });
}

export const signRx = (c: RxContent) => createHmac("sha256", secret()).update(canonical(c)).digest("hex");
export const verifyCode = (signature: string) => signature.slice(0, 16);

