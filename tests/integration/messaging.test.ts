import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { notify } from "@/server/audit";
import { emitEvent, processOutbox, webhookUrlProblem } from "@/server/outbox";
import { createApiKey, createWebhook, requireApiKey, revokeApiKey, rotateWebhookSecret } from "@/server/partners";
import { fakeSent } from "@/server/notify/providers";
import { verifySignature } from "@/lib/webhook-signature";
import { POST as hl7Post } from "@/app/api/partner/hl7/route";
import { readFileSync } from "node:fs";
import { makePatient } from "../support/factory";

let adminId = "";
let hospitalId = "";

beforeAll(async () => {
  adminId = (await db.user.findFirstOrThrow({ where: { role: "admin" } })).id;
  hospitalId = (await db.hospital.findFirstOrThrow({ where: { type: "hospital" } })).id;
});

let clock = 0;
async function drain(fetchImpl?: typeof fetch) {
  // each call moves the clock 7 hours ahead, past the longest backoff, so every retry is due
  clock += 7 * 3600_000;
  return processOutbox({ limit: 500, fetchImpl, now: new Date(Date.now() + clock) });
}

describe("T-069 notifications", () => {
  it("copies an in-app notification to SMS and e-mail, and respects opt-out", async () => {
    const { user } = await makePatient();
    await db.user.update({ where: { id: user.id }, data: { phone: "01055500011" } });
    await notify(user.id, "تم تحديد المندوب", "details stay in the app", "appointment");
    let msgs = await db.outboxMessage.findMany({ where: { target: { in: ["01055500011", user.email] } } });
    expect(msgs.map((m) => m.channel).sort()).toEqual(["email", "sms"]);
    expect(JSON.stringify(msgs.map((m) => m.payload))).not.toContain("details stay in the app");

    await db.notificationPreference.create({ data: { userId: user.id, channel: "sms", optedOut: true } });
    await notify(user.id, "تذكير", "x", "reminder");
    msgs = await db.outboxMessage.findMany({ where: { target: "01055500011" } });
    expect(msgs).toHaveLength(1); // no new SMS after opting out

    const before = fakeSent.length;
    await drain();
    expect(fakeSent.length).toBeGreaterThan(before);
    expect((await db.outboxMessage.findFirstOrThrow({ where: { target: "01055500011" } })).status).toBe("sent");
  });

  it("does not copy system notifications outside the app", async () => {
    const { user } = await makePatient();
    await notify(user.id, "system thing", "x", "system");
    expect(await db.outboxMessage.count({ where: { target: user.email } })).toBe(0);
  });

  it("retries a failing provider and gives up after the last attempt", async () => {
    const m = await db.outboxMessage.create({ data: { channel: "sms", topic: "notify.result", target: "fail-delivery-010", payload: { text: "x" } } });
    for (let i = 0; i < 10; i++) await drain();
    const after = await db.outboxMessage.findUniqueOrThrow({ where: { id: m.id } });
    expect(after.status).toBe("dead");
    expect(after.attempts).toBe(8);
    expect(after.lastError).toMatch(/refused/);
  });
});

describe("T-106 webhooks and partner keys", () => {
  it("rejects webhook URLs that are not public https", () => {
    expect(webhookUrlProblem("http://partner.example/hook")).toMatch(/https/);
    expect(webhookUrlProblem("https://127.0.0.1/hook")).toMatch(/public/);
    expect(webhookUrlProblem("https://10.0.0.5/hook")).toMatch(/public/);
    expect(webhookUrlProblem("https://partner.example/hook")).toBeNull();
  });

  it("delivers signed events and retries on server errors", async () => {
    const hook = await createWebhook(adminId, hospitalId, { url: "https://partner.example/hook", events: ["lab_order.updated"] });
    expect(await emitEvent(hospitalId, "lab_order.updated", { number: "LAB-T-1", status: "resulted" })).toBeGreaterThanOrEqual(1);
    expect(await emitEvent(hospitalId, "import.committed", { batchId: "b" })).toBe(0); // not subscribed

    let calls = 0;
    const received: { body: string; sig: string | null }[] = [];
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      calls++;
      if (calls === 1) return new Response("busy", { status: 503 });
      received.push({ body: String(init.body), sig: new Headers(init.headers).get("X-Telehealth-Signature") });
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    await drain(fakeFetch);
    await drain(fakeFetch);
    const mine = received.find((r) => r.body.includes("LAB-T-1"))!;
    expect(mine).toBeTruthy();
    expect(verifySignature(hook.secret, mine.sig, mine.body, Math.floor(Date.now() / 1000))).toBe(true);
    expect(JSON.parse(mine.body)).toMatchObject({ event: "lab_order.updated", data: { number: "LAB-T-1", status: "resulted" } });
  });

  it("authenticates partners by key and scope, and stops after revoke", async () => {
    const created = await createApiKey(adminId, { name: "HIS test", hospitalId, scopes: ["hl7:write"] });
    const req = (key: string) => new Request("http://x/api/partner/hl7", { method: "POST", headers: { Authorization: `Bearer ${key}` } });
    expect((await requireApiKey(req(created.key), "hl7:write")).hospitalId).toBe(hospitalId);
    await expect(requireApiKey(req(created.key), "webhooks:manage")).rejects.toMatchObject({ status: 403 });
    await expect(requireApiKey(req(created.key.slice(0, -1) + (created.key.endsWith("0") ? "1" : "0")), "hl7:write")).rejects.toMatchObject({ status: 401 });
    await revokeApiKey(adminId, created.id);
    await expect(requireApiKey(req(created.key), "hl7:write")).rejects.toMatchObject({ status: 401 });
  });

  it("accepts HL7 over HTTP and answers with ACKs", async () => {
    const { key } = await createApiKey(adminId, { name: "Lab system", hospitalId, scopes: ["hl7:write"] });
    const body = readFileSync("sample-data/migration/lab-results.hl7", "utf8");
    const res = await hl7Post(new Request("http://x/api/partner/hl7", { method: "POST", headers: { "X-Api-Key": key }, body }));
    expect(res.headers.get("content-type")).toContain("hl7");
    const text = await res.text();
    expect(text).toMatch(/MSA\|AE\|MSG0001/); // the text comment OBX is rejected, the rest is staged
    expect(text).toMatch(/MSA\|AE\|MSG0002/);
    const unauth = await hl7Post(new Request("http://x/api/partner/hl7", { method: "POST", body }));
    expect(unauth.status).toBe(401);
    expect(await unauth.text()).toMatch(/MSA\|AR\|MSG0001/);
  });
});

describe("webhook secret rotation (T-131)", () => {
  it("issues a new secret, stops using the old one, and keeps other organizations out", async () => {
    const hook = await createWebhook(adminId, hospitalId, { url: "https://partner.example/rotate", events: ["lab_order.updated"] });
    const r = await rotateWebhookSecret(adminId, hook.id, hospitalId);
    expect(r.secret).toMatch(/^whsec_/);
    expect(r.secret).not.toBe(hook.secret);
    expect((await db.webhookEndpoint.findUniqueOrThrow({ where: { id: hook.id } })).secret).toBe(r.secret);
    await expect(rotateWebhookSecret(adminId, hook.id, "another-hospital")).rejects.toMatchObject({ status: 404 });
  });
});

afterAll(() => undefined);
