// Signed session token shared by proxy.ts (optimistic route checks) and the server (real checks).
// Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload)). Works in any JS runtime.

export type Role = "patient" | "doctor" | "admin" | "lab" | "nurse" | "receptionist";

export interface SessionPayload {
  uid: string; // User.id
  role: Role;
  name: string;
  sv?: number; // User.sessionVersion when signed; a bump signs out every device
  exp: number; // unix seconds
}

export const SESSION_COOKIE = "th_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // one clinical shift

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set (32+ chars) in production");
  }
  return "dev-only-insecure-session-secret-change-me-please!!";
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/**
 * T-131: during a rotation the old secret goes in SESSION_SECRET_PREVIOUS for one shift (8 hours):
 * new sessions are signed with SESSION_SECRET, and sessions signed with the old one keep working
 * until they expire. Then remove SESSION_SECRET_PREVIOUS.
 */
function previousSecret(): string | null {
  const s = process.env.SESSION_SECRET_PREVIOUS;
  return s && s.length >= 32 ? s : null;
}

async function hmac(data: string, keyText = secret()): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyText),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export async function signSession(p: Omit<SessionPayload, "exp">): Promise<string> {
  const payload: SessionPayload = { ...p, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${b64url(await hmac(body))}`;
}

/** Constant-time compare of two strings. */
function sameText(expected: string, actual: string): boolean {
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  return diff === 0;
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const prev = previousSecret();
  const ok = sameText(b64url(await hmac(body)), sig) || (prev !== null && sameText(b64url(await hmac(body, prev)), sig));
  if (!ok) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as SessionPayload;
    if (payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

export function homeForRole(role: Role): string {
  const home: Record<Role, string> = { patient: "/patient/dashboard", doctor: "/doctor/dashboard", admin: "/admin/dashboard", lab: "/lab/dashboard", nurse: "/clinic/today", receptionist: "/clinic/today" };
  return home[role] ?? "/login";
}

/**
 * T-023: short-lived signed tickets for steps between password and session, such as
 * "password OK, waiting for the 2FA code". The HMAC input is prefixed, so a ticket can never
 * pass as a session token and a session token can never pass as a ticket.
 */
export interface Ticket { purpose: string; uid: string; exp: number }

export async function signTicket(purpose: string, uid: string, ttlSeconds: number): Promise<string> {
  const t: Ticket = { purpose, uid, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const body = b64url(enc.encode(JSON.stringify(t)));
  return `${body}.${b64url(await hmac(`ticket.${body}`))}`;
}

export async function verifyTicket(purpose: string, token: string | undefined): Promise<Ticket | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = b64url(await hmac(`ticket.${body}`));
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const t = JSON.parse(new TextDecoder().decode(fromB64url(body))) as Ticket;
    if (t.purpose !== purpose || t.exp < Date.now() / 1000) return null;
    return t;
  } catch {
    return null;
  }
}
