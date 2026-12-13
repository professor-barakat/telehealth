import "server-only";
import { cookies, headers } from "next/headers";
import { db } from "./db";
import { ApiError } from "./http";
import { currentRequest } from "./request-context";
import { SESSION_COOKIE, verifySession, type Role } from "@/lib/session-token";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  patientId: string | null;
  doctorId: string | null;
}

/**
 * T-086: the mobile app sends the same signed session token as "Authorization: Bearer <token>".
 * A browser always uses the cookie, which wins when both are present.
 */
async function bearerToken(): Promise<string | undefined> {
  try {
    const h = (await headers()).get("authorization");
    const m = h?.match(/^Bearer\s+([A-Za-z0-9_\-.]+)$/);
    return m?.[1];
  } catch {
    return undefined; // outside a request (scripts, tests)
  }
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? (await bearerToken());
  const session = await verifySession(token);
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.uid },
    include: { patient: { select: { id: true } }, doctor: { select: { id: true } } },
  });
  // Re-check in the DB so deactivated accounts lose access immediately.
  if (!user || user.status !== "active") return null;
  // T-023: "sign out everywhere", a 2FA change or a password change bumps sessionVersion.
  if ((session.sv ?? 0) !== user.sessionVersion) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as Role,
    patientId: user.patient?.id ?? null,
    doctorId: user.doctor?.id ?? null,
  };
}

export async function requireUser(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Not signed in");
  const ctx = currentRequest();
  if (ctx) ctx.userId = user.id; // T-027: log lines for this request name the user
  if (roles.length && !roles.includes(user.role)) throw new ApiError(403, "Forbidden");
  return user;
}

export async function requirePatient() {
  const u = await requireUser("patient");
  if (!u.patientId) throw new ApiError(403, "No patient profile");
  return u as CurrentUser & { patientId: string };
}

export async function requireDoctor() {
  const u = await requireUser("doctor");
  if (!u.doctorId) throw new ApiError(403, "No doctor profile");
  return u as CurrentUser & { doctorId: string };
}

/**
 * Row-level access: a patient can only touch their own record; a doctor can touch a patient
 * they have (or had) an appointment with; admins are excluded from clinical data on purpose.
 */
export async function assertCanAccessPatient(user: CurrentUser, patientId: string) {
  if (user.role === "patient" && user.patientId === patientId) return;
  if (user.role === "doctor" && user.doctorId) {
    const link = await db.appointment.findFirst({
      where: { patientId, doctorId: user.doctorId },
      select: { id: true },
    });
    if (link) return;
  }
  throw new ApiError(403, "No access to this patient");
}
