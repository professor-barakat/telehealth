import { beforeEach, describe, expect, it, vi } from "vitest";
import { jar, cookieStore } from "../support/cookie-jar";

// The mobile app has no cookie: it sends the token in the Authorization header.
const requestHeaders = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => cookieStore,
  headers: async () => ({ get: (k: string) => requestHeaders.get(k.toLowerCase()) ?? null }),
}));

import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { getCurrentUser } from "@/server/auth";
import { issueMobileToken } from "@/server/signin";
import { registerDevice, removeDevice } from "@/server/devices";
import { notify } from "@/server/audit";
import { processOutbox } from "@/server/outbox";
import { fakeSent } from "@/server/notify/providers";
import { hashPassword } from "@/server/password";
import { newTotpSecret, totp } from "@/lib/totp";
import { makePatient } from "../support/factory";

const status = async (p: Promise<unknown>) => { try { await p; return 200; } catch (e) { return (e as ApiError).status; } };
const deviceToken = (tag = "") => `fcm-${tag}${Math.random().toString(36).slice(2)}${"x".repeat(20)}`;

async function account(extra: Record<string, unknown> = {}) {
  const { user } = await makePatient();
  return db.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword("Secret#123"), ...extra } });
}

beforeEach(() => { jar.clear(); requestHeaders.clear(); });

describe("mobile sign-in with a Bearer token (T-086)", () => {
  it("issues a token that signs the app in through the Authorization header", async () => {
    const u = await account();
    const r = await issueMobileToken(u.email, "Secret#123", undefined, null);
    expect(r.tokenType).toBe("Bearer");
    expect(await getCurrentUser()).toBeNull();
    requestHeaders.set("authorization", `Bearer ${r.token}`);
    expect((await getCurrentUser())?.id).toBe(u.id);
    expect(jar.size).toBe(0); // no cookie was set
  });

  it("refuses a wrong password and a tampered token", async () => {
    const u = await account();
    expect(await status(issueMobileToken(u.email, "nope", undefined, null))).toBe(401);
    const { token } = await issueMobileToken(u.email, "Secret#123", undefined, null);
    requestHeaders.set("authorization", `Bearer ${token.slice(0, -2)}xx`);
    expect(await getCurrentUser()).toBeNull();
  });

  it("needs the authenticator code when 2FA is on", async () => {
    const secret = newTotpSecret();
    const u = await account({ totpSecret: secret, totpEnabled: true });
    const e = await issueMobileToken(u.email, "Secret#123", undefined, null).catch((x) => x as ApiError);
    expect(e).toMatchObject({ status: 401, details: { mfaRequired: true } });
    expect(await status(issueMobileToken(u.email, "Secret#123", "000000", null))).toBe(401);
    expect((await issueMobileToken(u.email, "Secret#123", totp(secret), null)).user.id).toBe(u.id);
  });

  it("stops working after 'sign out everywhere' and for an inactive account", async () => {
    const u = await account();
    const { token } = await issueMobileToken(u.email, "Secret#123", undefined, null);
    requestHeaders.set("authorization", `Bearer ${token}`);
    await db.user.update({ where: { id: u.id }, data: { sessionVersion: { increment: 1 } } });
    expect(await getCurrentUser()).toBeNull();
    await db.user.update({ where: { id: u.id }, data: { status: "inactive" } });
    expect(await status(issueMobileToken(u.email, "Secret#123", undefined, null))).toBe(403);
  });
});

describe("push notifications (T-086)", () => {
  it("pushes a copy to each registered phone with nothing clinical in it, and respects opt-out", async () => {
    const u = await account();
    const t1 = deviceToken(); const t2 = deviceToken();
    await registerDevice(u.id, { token: t1, platform: "android", appVersion: "1.0.0" });
    await registerDevice(u.id, { token: t2, platform: "ios" });
    await notify(u.id, "Lab result ready", "HbA1c 9.1%", "result");
    await processOutbox({ limit: 500 });
    const pushes = fakeSent.filter((m) => m.channel === "push" && (m.to === t1 || m.to === t2));
    expect(pushes).toHaveLength(2);
    expect(pushes.every((p) => !p.text.includes("9.1"))).toBe(true);

    await db.notificationPreference.create({ data: { userId: u.id, channel: "push", optedOut: true } });
    await notify(u.id, "Appointment moved", "x", "appointment");
    expect(await db.outboxMessage.count({ where: { channel: "push", target: { in: [t1, t2] }, topic: "notify.appointment" } })).toBe(0);
  });

  it("moves a phone to the account that signed in last, and only the owner removes it", async () => {
    const a = await account(); const b = await account();
    const t = deviceToken();
    await registerDevice(a.id, { token: t, platform: "android" });
    expect((await registerDevice(b.id, { token: t, platform: "android" })).movedFromAnotherAccount).toBe(true);
    expect(await db.deviceToken.count({ where: { token: t, userId: b.id } })).toBe(1);
    expect((await removeDevice(a.id, t)).removed).toBe(0);
    expect((await removeDevice(b.id, t)).removed).toBe(1);
    await expect(registerDevice(a.id, { token: "short", platform: "android" })).rejects.toThrow();
  });

  it("forgets a phone whose app was uninstalled", async () => {
    const u = await account();
    const t = deviceToken("unregistered-");
    await registerDevice(u.id, { token: t, platform: "android" });
    await notify(u.id, "Reminder", "x", "reminder");
    await processOutbox({ limit: 500 });
    expect(await db.deviceToken.count({ where: { token: t } })).toBe(0);
    expect((await db.outboxMessage.findFirstOrThrow({ where: { target: t } })).status).toBe("dead");
  });
});
