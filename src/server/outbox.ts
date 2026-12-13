import "server-only";
import { db } from "./db";
import { providerFor, enabledChannels, DeviceGoneError, type Channel } from "./notify/providers";
import { renderExternal, EXTERNAL_TYPES, type NotificationType } from "@/lib/notify-templates";
import { MAX_ATTEMPTS, backoffMs, isRetryableStatus } from "@/lib/outbox-policy";
import { signPayload, SIGNATURE_HEADER } from "@/lib/webhook-signature";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient | typeof db;

export const WEBHOOK_EVENTS = ["lab_order.updated", "import.committed"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** T-106: queue a webhook for every active endpoint of the hospital subscribed to this event. */
export async function emitEvent(hospitalId: string | null | undefined, event: WebhookEvent, data: Record<string, unknown>, tx: Tx = db) {
  if (!hospitalId) return 0;
  const endpoints = await tx.webhookEndpoint.findMany({ where: { hospitalId, active: true } });
  const targets = endpoints.filter((e) => Array.isArray(e.events) && (e.events as string[]).includes(event));
  for (const e of targets) {
    await tx.outboxMessage.create({
      data: { channel: "webhook", topic: event, target: e.id, payload: { event, createdAt: new Date().toISOString(), data } as Prisma.InputJsonValue },
    });
  }
  return targets.length;
}

/** T-069: copy an in-app notification to the user's outside channels, unless they opted out. */
export async function enqueueUserNotification(userId: string, type: string, title: string) {
  if (!(EXTERNAL_TYPES as string[]).includes(type)) return 0;
  const user = await db.user.findUnique({ where: { id: userId }, select: { phone: true, email: true, status: true } });
  if (!user || user.status !== "active") return 0;
  const prefs = await db.notificationPreference.findMany({ where: { userId, optedOut: true } });
  const off = new Set(prefs.map((p) => p.channel));
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  let n = 0;
  for (const channel of enabledChannels()) {
    if (off.has(channel)) continue;
    const to = channel === "email" ? user.email : user.phone;
    if (!to) continue;
    await db.outboxMessage.create({
      data: { channel, topic: `notify.${type}`, target: to, payload: renderExternal(channel, type as NotificationType, title, appUrl) },
    });
    n++;
  }
  // T-086: push to each registered phone
  if (!off.has("push")) {
    const devices = await db.deviceToken.findMany({ where: { userId }, select: { token: true } });
    for (const d of devices) {
      await db.outboxMessage.create({ data: { channel: "push", topic: `notify.${type}`, target: d.token, payload: renderExternal("push", type as NotificationType, title, appUrl) } });
      n++;
    }
  }
  return n;
}

/** Webhook URLs must be https and must not point inside the platform's own network. */
export function webhookUrlProblem(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return "not a valid URL"; }
  const allowHttp = process.env.WEBHOOK_ALLOW_HTTP === "1";
  if (u.protocol !== "https:" && !(allowHttp && u.protocol === "http:")) return "must use https";
  const h = u.hostname.replace(/^\[|\]$/g, "");
  if (!allowHttp && (/^(localhost|0\.0\.0\.0|::1?)$/i.test(h) || /^(127|10)\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /\.(local|internal)$/i.test(h))) {
    return "must be a public address";
  }
  return null;
}

type Fetch = typeof fetch;

async function deliverOne(m: { id: string; channel: string; topic: string; target: string; payload: Prisma.JsonValue }, fetchImpl: Fetch): Promise<{ ref?: string; retry: boolean; error?: string }> {
  if (m.channel === "webhook") {
    const endpoint = await db.webhookEndpoint.findUnique({ where: { id: m.target } });
    if (!endpoint || !endpoint.active) return { retry: false, error: "endpoint removed or disabled" };
    const problem = webhookUrlProblem(endpoint.url);
    if (problem) return { retry: false, error: `endpoint URL ${problem}` };
    const body = JSON.stringify({ id: m.id, ...(m.payload as object) });
    try {
      const res = await fetchImpl(endpoint.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", [SIGNATURE_HEADER]: signPayload(endpoint.secret, body, Math.floor(Date.now() / 1000)), "X-Telehealth-Event": m.topic, "X-Telehealth-Delivery": m.id },
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return { ref: `http-${res.status}`, retry: false };
      return { retry: isRetryableStatus(res.status), error: `HTTP ${res.status}` };
    } catch (e) {
      return { retry: true, error: (e as Error).message };
    }
  }
  try {
    const p = m.payload as { subject?: string; text: string };
    const { ref } = await providerFor(m.channel as Channel).send({ to: m.target, subject: p.subject, text: p.text });
    return { ref, retry: false };
  } catch (e) {
    if (e instanceof DeviceGoneError) {
      // The app was removed from that phone: forget the token so we stop sending to it.
      await db.deviceToken.deleteMany({ where: { token: m.target } });
      return { retry: false, error: e.message };
    }
    return { retry: true, error: (e as Error).message };
  }
}

/**
 * T-023: sends one message straight away (used for sign-in codes, which expire in minutes).
 * If it fails it stays pending and the cron retries it. Sign-in codes never stay readable in the
 * table: the text is wiped once the message leaves.
 */
export async function deliverNow(id: string, fetchImpl: Fetch = fetch) {
  const m = await db.outboxMessage.findUnique({ where: { id } });
  if (!m || m.status !== "pending") return false;
  const claimed = await db.outboxMessage.updateMany({ where: { id, status: "pending", attempts: m.attempts }, data: { attempts: { increment: 1 } } });
  if (!claimed.count) return false;
  const r = await deliverOne(m, fetchImpl);
  if (r.error) {
    await db.outboxMessage.update({ where: { id }, data: { lastError: r.error, nextAttemptAt: new Date(Date.now() + backoffMs(m.attempts + 1)) } });
    return false;
  }
  await db.outboxMessage.update({ where: { id }, data: { status: "sent", sentAt: new Date(), providerRef: r.ref, lastError: null, ...redactedPayload(m.topic) } });
  return true;
}

function redactedPayload(topic: string) {
  return topic.startsWith("auth.") ? { payload: { text: "[redacted after sending]" } } : {};
}

/** Delivers due messages. Run by the cron route every minute (and by tests directly). */
export async function processOutbox(opts: { limit?: number; now?: Date; fetchImpl?: Fetch } = {}) {
  const now = opts.now ?? new Date();
  const due = await db.outboxMessage.findMany({ where: { status: "pending", nextAttemptAt: { lte: now } }, orderBy: { createdAt: "asc" }, take: opts.limit ?? 50 });
  const result = { sent: 0, retried: 0, dead: 0 };
  for (const m of due) {
    // Claim the row so two workers never send the same message.
    const claimed = await db.outboxMessage.updateMany({ where: { id: m.id, status: "pending", attempts: m.attempts }, data: { attempts: { increment: 1 } } });
    if (!claimed.count) continue;
    const attempts = m.attempts + 1;
    const r = await deliverOne(m, opts.fetchImpl ?? fetch);
    if (!r.error) {
      await db.outboxMessage.update({ where: { id: m.id }, data: { status: "sent", sentAt: new Date(), providerRef: r.ref, lastError: null, ...redactedPayload(m.topic) } });
      result.sent++;
    } else if (r.retry && attempts < MAX_ATTEMPTS) {
      await db.outboxMessage.update({ where: { id: m.id }, data: { lastError: r.error, nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)) } });
      result.retried++;
    } else {
      await db.outboxMessage.update({ where: { id: m.id }, data: { status: "dead", lastError: r.error, ...redactedPayload(m.topic) } });
      result.dead++;
    }
  }
  return result;
}
