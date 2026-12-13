import { beforeEach, describe, expect, it, vi } from "vitest";
import { jar, cookieStore } from "../support/cookie-jar";

vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));

import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { getCurrentUser } from "@/server/auth";
import { completeFirstFactor, completeMfa, requestSmsOtp, verifySmsOtp, assertNotLocked, recordFailure, MFA_COOKIE } from "@/server/signin";
import { fakeSent } from "@/server/notify/providers";
import { newTotpSecret, totp } from "@/lib/totp";
import { SESSION_COOKIE } from "@/lib/session-token";
import { recordConsents, consentStateAt } from "@/server/consent";
import { makePatient } from "../support/factory";

async function fresh(extra: Record<string, unknown> = {}) {
  const { user, patient } = await makePatient();
  const u = await db.user.update({ where: { id: user.id }, data: { phone: `+2010${Math.floor(Math.random() * 1e8)}`, ...extra } });
  return { user: u, patient };
}

const status = async (p: Promise<unknown>) => { try { await p; return 200; } catch (e) { return (e as ApiError).status; } };
const lastSmsCode = (to: string) => fakeSent.filter((m) => m.to === to).at(-1)?.text.match(/\d{6}/)?.[0];

beforeEach(() => jar.clear());

describe("password sign-in steps (T-023)", () => {
  it("starts a session straight away when 2FA is off", async () => {
    const { user } = await fresh();
    const r = await completeFirstFactor(user, "password", null);
    expect(r).toMatchObject({ role: "patient" });
    expect((await getCurrentUser())?.id).toBe(user.id);
  });

  it("asks for the authenticator code when 2FA is on, then signs in", async () => {
    const secret = newTotpSecret();
    const { user } = await fresh({ totpSecret: secret, totpEnabled: true });
    expect(await completeFirstFactor(user, "password", null)).toEqual({ mfaRequired: true });
    expect(jar.has(SESSION_COOKIE)).toBe(false);
    expect(jar.has(MFA_COOKIE)).toBe(true);
    expect(await status(completeMfa("000000" === totp(secret) ? "111111" : "000000", null))).toBe(401);
    await completeMfa(totp(secret), null);
    expect((await getCurrentUser())?.id).toBe(user.id);
    expect(jar.has(MFA_COOKIE)).toBe(false);
  });

  it("locks the account after five failures", async () => {
    let { user } = await fresh();
    for (let i = 0; i < 5; i++) {
      await recordFailure(user, "LOGIN_FAILED", undefined, null);
      user = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    }
    expect(await status(Promise.resolve().then(() => assertNotLocked(user)))).toBe(423);
    const audit = await db.auditLog.findFirst({ where: { userId: user.id, action: "ACCOUNT_LOCKED" } });
    expect(audit).not.toBeNull();
  });

  it("signs out every device when sessionVersion goes up", async () => {
    const { user } = await fresh();
    await completeFirstFactor(user, "password", null);
    expect(await getCurrentUser()).not.toBeNull();
    await db.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
    expect(await getCurrentUser()).toBeNull();
  });
});

describe("SMS code sign-in (T-023)", () => {
  it("sends a code, signs in once with it, and wipes it from the outbox", async () => {
    const { user } = await fresh();
    await requestSmsOtp(user.email, null);
    const code = lastSmsCode(user.phone!)!;
    expect(code).toMatch(/^\d{6}$/);
    const row = await db.outboxMessage.findFirst({ where: { target: user.phone!, topic: "auth.otp" }, orderBy: { createdAt: "desc" } });
    expect(row?.status).toBe("sent");
    expect(JSON.stringify(row?.payload)).not.toContain(code);
    const stored = await db.loginOtp.findFirst({ where: { userId: user.id } });
    expect(stored?.codeHash).not.toContain(code);

    await verifySmsOtp(user.email, code, null);
    expect((await getCurrentUser())?.id).toBe(user.id);
    expect(await status(verifySmsOtp(user.email, code, null))).toBe(401); // single use
  });

  it("gives the same answer for unknown e-mails and sends nothing", async () => {
    const before = fakeSent.length;
    expect(await requestSmsOtp("nobody-here@test.local", null)).toEqual({ sent: true });
    expect(fakeSent.length).toBe(before);
  });

  it("only works for patients", async () => {
    const doc = await db.user.findFirstOrThrow({ where: { role: "doctor", phone: { not: null } } });
    const before = fakeSent.length;
    await requestSmsOtp(doc.email, null);
    expect(fakeSent.length).toBe(before);
  });

  it("allows 3 codes per 15 minutes and kills a code after 5 wrong tries", async () => {
    const { user } = await fresh();
    for (let i = 0; i < 3; i++) await requestSmsOtp(user.email, null);
    expect(await status(requestSmsOtp(user.email, null))).toBe(429);
    const code = lastSmsCode(user.phone!)!;
    const wrong = code === "999999" ? "999998" : "999999";
    for (let i = 0; i < 5; i++) expect(await status(verifySmsOtp(user.email, wrong, null))).toBe(401);
    // The account is now locked, and the code is dead anyway.
    expect(await status(verifySmsOtp(user.email, code, null))).toBe(423);
  });

  it("an older code stops working when a new one is sent", async () => {
    const { user } = await fresh();
    await requestSmsOtp(user.email, null);
    const first = lastSmsCode(user.phone!)!;
    await requestSmsOtp(user.email, null);
    const second = lastSmsCode(user.phone!)!;
    if (first !== second) expect(await status(verifySmsOtp(user.email, first, null))).toBe(401);
    await verifySmsOtp(user.email, second, null);
    expect((await getCurrentUser())?.id).toBe(user.id);
  });
});

describe("consent history (T-079)", () => {
  it("keeps every change and answers what was agreed at a past moment", async () => {
    const { patient } = await fresh();
    await recordConsents(patient.id, { telehealth: true, ai_processing: true }, { source: "registration", byUserId: null, ip: null });
    const mid = new Date();
    await new Promise((r) => setTimeout(r, 5));
    await recordConsents(patient.id, { ai_processing: false }, { source: "settings", byUserId: null, ip: null });
    expect(await consentStateAt(patient.id, mid)).toEqual({ telehealth: true, ai_processing: true });
    expect(await consentStateAt(patient.id)).toEqual({ telehealth: true, ai_processing: false });
    expect(await db.consentRecord.count({ where: { patientId: patient.id } })).toBe(3);
  });

  it("seeded patients have their consents on record", async () => {
    const p = await db.patientProfile.findFirstOrThrow({ where: { user: { email: "omar.khaled@email.com" } } });
    expect(await db.consentRecord.count({ where: { patientId: p.id } })).toBeGreaterThan(0);
  });
});
