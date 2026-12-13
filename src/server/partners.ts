import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { ApiError } from "./http";
import { audit } from "./audit";
import { generateApiKey, keyFromHeaders, keyMatches, keyPrefix, API_SCOPES, type ApiScope } from "@/lib/api-keys";
import { WEBHOOK_EVENTS, webhookUrlProblem } from "./outbox";

export interface PartnerCtx { keyId: string; hospitalId: string; createdById: string | null; scopes: string[] }

/** Authenticates a partner request by its API key and checks the scope. */
export async function requireApiKey(req: Request, scope: ApiScope): Promise<PartnerCtx> {
  const key = keyFromHeaders(req.headers);
  const prefix = key ? keyPrefix(key) : null;
  if (!key || !prefix) throw new ApiError(401, "Missing or malformed API key");
  const row = await db.apiKey.findUnique({ where: { prefix } });
  if (!row || row.revokedAt || !keyMatches(key, row.keyHash)) throw new ApiError(401, "Invalid API key");
  const scopes = Array.isArray(row.scopes) ? (row.scopes as string[]) : [];
  if (!scopes.includes(scope)) throw new ApiError(403, `API key lacks scope ${scope}`);
  // T-115: a switched-off organization's keys stop working at once
  const tenant = await db.hospital.findUnique({ where: { id: row.hospitalId }, select: { status: true } });
  if (tenant?.status === "inactive") throw new ApiError(403, "This organization is switched off");
  await db.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } });
  return { keyId: row.id, hospitalId: row.hospitalId, createdById: row.createdById, scopes };
}

export async function createApiKey(adminId: string, input: { name: string; hospitalId: string; scopes: string[] }) {
  const name = input.name?.trim();
  if (!name) throw new ApiError(400, "name is required");
  if (!(await db.hospital.findUnique({ where: { id: input.hospitalId } }))) throw new ApiError(404, "hospital not found");
  const scopes = [...new Set(input.scopes ?? [])];
  if (!scopes.length || scopes.some((s) => !(API_SCOPES as readonly string[]).includes(s))) throw new ApiError(400, `scopes must be from: ${API_SCOPES.join(", ")}`);
  const { key, prefix, hash } = generateApiKey();
  const row = await db.apiKey.create({ data: { name, hospitalId: input.hospitalId, prefix, keyHash: hash, scopes, createdById: adminId } });
  await audit(adminId, "apikey.create", "ApiKey", row.id, `${name} (${prefix}) ${scopes.join(",")}`);
  return { id: row.id, prefix, key, scopes, note: "Copy the key now: it is not shown again." };
}

export async function revokeApiKey(adminId: string, id: string) {
  const row = await db.apiKey.update({ where: { id }, data: { revokedAt: new Date() } }).catch(() => null);
  if (!row) throw new ApiError(404, "API key not found");
  await audit(adminId, "apikey.revoke", "ApiKey", id, row.prefix);
  return { id, revokedAt: row.revokedAt };
}

export async function listApiKeys() {
  const rows = await db.apiKey.findMany({ orderBy: { createdAt: "desc" } });
  return rows.map(({ keyHash: _hash, ...r }) => r);
}

export async function createWebhook(actorId: string | null, hospitalId: string, input: { url: string; events: string[] }) {
  const problem = webhookUrlProblem(input.url ?? "");
  if (problem) throw new ApiError(400, `url ${problem}`);
  const events = [...new Set(input.events ?? [])];
  if (!events.length || events.some((e) => !(WEBHOOK_EVENTS as readonly string[]).includes(e))) throw new ApiError(400, `events must be from: ${WEBHOOK_EVENTS.join(", ")}`);
  const secret = `whsec_${randomBytes(24).toString("hex")}`;
  const row = await db.webhookEndpoint.create({ data: { hospitalId, url: input.url, secret, events } });
  await audit(actorId, "webhook.create", "WebhookEndpoint", row.id, `${input.url} ${events.join(",")}`);
  return { id: row.id, url: row.url, events, secret, note: "Store the secret now to verify signatures: it is not shown again." };
}

export async function listWebhooks(hospitalId?: string) {
  const rows = await db.webhookEndpoint.findMany({ where: hospitalId ? { hospitalId } : {}, orderBy: { createdAt: "desc" } });
  return rows.map(({ secret: _s, ...r }) => r);
}

/**
 * T-131: new signing secret for a webhook. The old one stops working at once, so the partner should
 * update their receiver right after (the response shows the new secret once).
 */
export async function rotateWebhookSecret(actorId: string | null, id: string, hospitalId?: string) {
  const row = await db.webhookEndpoint.findUnique({ where: { id } });
  if (!row || (hospitalId && row.hospitalId !== hospitalId)) throw new ApiError(404, "webhook not found");
  const secret = `whsec_${randomBytes(24).toString("hex")}`;
  await db.webhookEndpoint.update({ where: { id }, data: { secret } });
  await audit(actorId, "webhook.rotate_secret", "WebhookEndpoint", id, row.url);
  return { id, secret, note: "Store the new secret now: it is not shown again. The old secret no longer signs deliveries." };
}

export async function disableWebhook(actorId: string | null, id: string, hospitalId?: string) {
  const row = await db.webhookEndpoint.findUnique({ where: { id } });
  if (!row || (hospitalId && row.hospitalId !== hospitalId)) throw new ApiError(404, "webhook not found");
  await db.webhookEndpoint.update({ where: { id }, data: { active: false } });
  await audit(actorId, "webhook.disable", "WebhookEndpoint", id, row.url);
  return { id, active: false };
}
