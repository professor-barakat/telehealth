import { db } from "@/server/db";
import { ApiError, handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { CHANNELS, enabledChannels, type Channel } from "@/server/notify/providers";

// T-069: each user turns SMS / WhatsApp / e-mail / push (T-086) copies on or off. In-app notifications always stay on.
export const GET = handle(async () => {
  const user = await requireUser();
  const prefs = await db.notificationPreference.findMany({ where: { userId: user.id } });
  const off = new Set(prefs.filter((p) => p.optedOut).map((p) => p.channel));
  const enabled = new Set(enabledChannels());
  return ok(CHANNELS.map((c) => ({ channel: c, available: c === "push" || enabled.has(c), on: !off.has(c) })));
});

export const PUT = handle(async (req: Request) => {
  const user = await requireUser();
  const body = (await req.json()) as { channel?: string; on?: boolean };
  if (!body.channel || !(CHANNELS as string[]).includes(body.channel) || typeof body.on !== "boolean") throw new ApiError(400, "channel and on are required");
  const channel = body.channel as Channel;
  await db.notificationPreference.upsert({
    where: { userId_channel: { userId: user.id, channel } },
    create: { userId: user.id, channel, optedOut: !body.on },
    update: { optedOut: !body.on },
  });
  await audit(user.id, body.on ? "notify.opt_in" : "notify.opt_out", "NotificationPreference", null, channel);
  return ok({ channel, on: body.on });
});
