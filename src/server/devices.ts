import "server-only";
// T-086: phones that receive push notifications.
import { z } from "zod";
import { db } from "./db";
import { audit } from "./audit";

export const DeviceBody = z.object({
  token: z.string().trim().min(16).max(4096),
  platform: z.enum(["ios", "android", "web"]),
  appVersion: z.string().trim().max(32).optional(),
});

/**
 * Registers (or refreshes) this phone for the signed-in user. If another account used the same
 * phone before, the token moves to this account, so the previous person stops getting pushes there.
 */
export async function registerDevice(userId: string, body: unknown, ip?: string | null) {
  const b = DeviceBody.parse(body);
  const before = await db.deviceToken.findUnique({ where: { token: b.token }, select: { userId: true } });
  const d = await db.deviceToken.upsert({
    where: { token: b.token },
    create: { userId, token: b.token, platform: b.platform, appVersion: b.appVersion },
    update: { userId, platform: b.platform, appVersion: b.appVersion, lastSeenAt: new Date() },
  });
  if (!before || before.userId !== userId) await audit(userId, "device.register", "DeviceToken", d.id, b.platform, ip);
  return { id: d.id, platform: d.platform, movedFromAnotherAccount: !!before && before.userId !== userId };
}

/** Sign-out on the phone: stop pushing to it. Only the owner can remove a token. */
export async function removeDevice(userId: string, token: string, ip?: string | null) {
  const r = await db.deviceToken.deleteMany({ where: { token, userId } });
  if (r.count) await audit(userId, "device.remove", "DeviceToken", null, undefined, ip);
  return { removed: r.count };
}

export async function listDevices(userId: string) {
  return db.deviceToken.findMany({ where: { userId }, select: { id: true, platform: true, appVersion: true, createdAt: true, lastSeenAt: true }, orderBy: { lastSeenAt: "desc" } });
}
