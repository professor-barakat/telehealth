import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";
import { ApiError } from "./http";
import { audit } from "./audit";
import { verifyPassword } from "./password";
import { deliverNow } from "./outbox";
import { afterFailedLogin, isLocked } from "@/lib/lockout";
import { verifyTotp } from "@/lib/totp";
import { signSession, signTicket, verifyTicket, SESSION_COOKIE, SESSION_TTL_SECONDS, homeForRole, type Role } from "@/lib/session-token";

export const MFA_COOKIE = "th_mfa";
const MFA_TTL_SECONDS = 5 * 60;
export const OTP_TTL_MINUTES = 5;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_PER_15_MIN = 3;

type SigninUser = { id: string; name: string; role: string; status: string; totpEnabled: boolean; sessionVersion: number; lockedUntil: Date | null; failedLogins: number };

const cookieOpts = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge });

/** Refuses a locked account. Same message for every reason, so nobody learns which accounts exist. */
export function assertNotLocked(user: Pick<SigninUser, "lockedUntil">) {
  if (isLocked(user.lockedUntil)) throw new ApiError(423, "Too many failed attempts. Try again in 15 minutes.");
}

export async function recordFailure(user: SigninUser | null, action: string, detail: string | undefined, ip: string | null) {
  if (user) {
    const next = afterFailedLogin(user.failedLogins);
    await db.user.update({ where: { id: user.id }, data: next });
    if (next.lockedUntil) await audit(user.id, "ACCOUNT_LOCKED", "auth", user.id, undefined, ip);
  }
  await audit(user?.id ?? null, action, "auth", null, detail, ip);
}

/** First factor passed. Either starts the session, or asks for the authenticator code first. */
export async function completeFirstFactor(user: SigninUser, method: "password" | "sms_otp", ip: string | null) {
  if (user.status !== "active") throw new ApiError(403, "Account is inactive");
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  if (user.totpEnabled) {
    (await cookies()).set(MFA_COOKIE, await signTicket("mfa", user.id, MFA_TTL_SECONDS), cookieOpts(MFA_TTL_SECONDS));
    await audit(user.id, "LOGIN_MFA_REQUIRED", "auth", user.id, method, ip);
    return { mfaRequired: true as const };
  }
  return startSession(user, method, ip);
}

export async function startSession(user: Pick<SigninUser, "id" | "name" | "role" | "sessionVersion">, method: string, ip: string | null) {
  const token = await signSession({ uid: user.id, role: user.role as Role, name: user.name, sv: user.sessionVersion });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, cookieOpts(SESSION_TTL_SECONDS));
  jar.delete(MFA_COOKIE);
  await audit(user.id, "LOGIN", "auth", user.id, method, ip);
  return { role: user.role, redirect: homeForRole(user.role as Role) };
}

/** Second step: the 6-digit code from the authenticator app. */
export async function completeMfa(code: string, ip: string | null) {
  const ticket = await verifyTicket("mfa", (await cookies()).get(MFA_COOKIE)?.value);
  if (!ticket) throw new ApiError(401, "The sign-in step expired. Sign in again.");
  const user = await db.user.findUnique({ where: { id: ticket.uid } });
  if (!user || !user.totpEnabled || !user.totpSecret) throw new ApiError(401, "The sign-in step expired. Sign in again.");
  assertNotLocked(user);
  if (!verifyTotp(user.totpSecret, code)) {
    await recordFailure(user, "MFA_FAILED", undefined, ip);
    throw new ApiError(401, "Wrong code");
  }
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  return startSession(user, "totp", ip);
}

export function hashOtp(userId: string, code: string) {
  return createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

/**
 * Sends a sign-in code by SMS to the phone on a patient's account. Always answers the same way,
 * so the endpoint never tells anyone whether an e-mail is registered.
 */
export async function requestSmsOtp(email: string, ip: string | null) {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || user.role !== "patient" || user.status !== "active" || !user.phone || isLocked(user.lockedUntil)) {
    await audit(user?.id ?? null, "OTP_REQUEST_IGNORED", "auth", null, undefined, ip);
    return { sent: true };
  }
  const recent = await db.loginOtp.count({ where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 15 * 60_000) } } });
  if (recent >= OTP_MAX_PER_15_MIN) throw new ApiError(429, "Too many codes requested. Wait a few minutes.");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.loginOtp.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }); // older codes stop working
  await db.loginOtp.create({ data: { userId: user.id, codeHash: hashOtp(user.id, code), expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60_000) } });
  const msg = await db.outboxMessage.create({
    data: { channel: "sms", topic: "auth.otp", target: user.phone, payload: { text: `رمز الدخول: ${code}. صالح ${OTP_TTL_MINUTES} دقائق. لا تشاركه مع أحد.` } },
  });
  await deliverNow(msg.id);
  await audit(user.id, "OTP_SENT", "auth", user.id, undefined, ip);
  return { sent: true };
}

export async function verifySmsOtp(email: string, code: string, ip: string | null) {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (user) assertNotLocked(user);
  const otp = user && (await db.loginOtp.findFirst({ where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }));
  if (!user || !otp || otp.attempts >= OTP_MAX_ATTEMPTS) {
    await recordFailure(user, "OTP_FAILED", "no live code", ip);
    throw new ApiError(401, "Wrong or expired code");
  }
  const good = timingSafeEqual(Buffer.from(hashOtp(user.id, code)), Buffer.from(otp.codeHash));
  if (!good) {
    await db.loginOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    await recordFailure(user, "OTP_FAILED", undefined, ip);
    throw new ApiError(401, "Wrong or expired code");
  }
  // Single use: only the request that flips usedAt wins.
  const used = await db.loginOtp.updateMany({ where: { id: otp.id, usedAt: null }, data: { usedAt: new Date() } });
  if (!used.count) throw new ApiError(401, "Wrong or expired code");
  return completeFirstFactor(user, "sms_otp", ip);
}

/**
 * T-086: the mobile app's sign-in. Password, plus the authenticator code in the same request when
 * the account has 2FA. Returns the signed token for the Authorization header instead of a cookie.
 * Lockout, inactive accounts and "sign out everywhere" (sessionVersion) work exactly as on the web.
 */
export async function issueMobileToken(email: string, password: string, totpCode: string | undefined, ip: string | null) {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (user) assertNotLocked(user);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    await recordFailure(user, "LOGIN_FAILED", email, ip);
    throw new ApiError(401, "Wrong email or password");
  }
  if (user.status !== "active") throw new ApiError(403, "Account is inactive");
  if (user.totpEnabled) {
    if (!totpCode) throw new ApiError(401, "Enter the code from your authenticator app", { mfaRequired: true });
    if (!user.totpSecret || !verifyTotp(user.totpSecret, totpCode)) {
      await recordFailure(user, "MFA_FAILED", undefined, ip);
      throw new ApiError(401, "Wrong code");
    }
  }
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  const token = await signSession({ uid: user.id, role: user.role as Role, name: user.name, sv: user.sessionVersion });
  await audit(user.id, "LOGIN", "auth", user.id, user.totpEnabled ? "mobile:password+totp" : "mobile:password", ip);
  return {
    token, tokenType: "Bearer" as const,
    expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString(),
    user: { id: user.id, name: user.name, role: user.role },
  };
}
