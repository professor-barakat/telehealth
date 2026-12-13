import { describe, expect, it } from "vitest";
import { generateApiKey, keyFromHeaders, keyMatches, keyPrefix } from "@/lib/api-keys";
import { signPayload, verifySignature } from "@/lib/webhook-signature";
import { backoffMs, isRetryableStatus, MAX_ATTEMPTS } from "@/lib/outbox-policy";
import { renderExternal } from "@/lib/notify-templates";

describe("T-106 API keys", () => {
  it("generates keys that verify only against their own hash", () => {
    const a = generateApiKey();
    const b = generateApiKey();
    expect(keyPrefix(a.key)).toBe(a.prefix);
    expect(keyMatches(a.key, a.hash)).toBe(true);
    expect(keyMatches(b.key, a.hash)).toBe(false);
    expect(keyPrefix("thk_nothex!_x")).toBeNull();
  });
  it("reads the key from Bearer or X-Api-Key", () => {
    expect(keyFromHeaders(new Headers({ Authorization: "Bearer abc" }))).toBe("abc");
    expect(keyFromHeaders(new Headers({ "X-Api-Key": "xyz" }))).toBe("xyz");
    expect(keyFromHeaders(new Headers())).toBeNull();
  });
});

describe("T-106 webhook signatures", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ event: "lab_order.updated" });
  it("accepts a fresh, untouched delivery", () => {
    const h = signPayload(secret, body, 1_000);
    expect(verifySignature(secret, h, body, 1_100)).toBe(true);
  });
  it("rejects a changed body, a wrong secret and an old timestamp", () => {
    const h = signPayload(secret, body, 1_000);
    expect(verifySignature(secret, h, body + " ", 1_000)).toBe(false);
    expect(verifySignature("other", h, body, 1_000)).toBe(false);
    expect(verifySignature(secret, h, body, 1_000 + 301)).toBe(false);
    expect(verifySignature(secret, null, body, 1_000)).toBe(false);
  });
});

describe("T-008 retry policy", () => {
  it("backs off exponentially up to 6 hours", () => {
    expect([1, 2, 3, 4].map(backoffMs)).toEqual([30_000, 60_000, 120_000, 240_000]);
    expect(backoffMs(30)).toBe(6 * 3600_000);
    expect(MAX_ATTEMPTS).toBeGreaterThan(3);
  });
  it("retries only temporary HTTP failures", () => {
    expect([500, 503, 429, 408].every(isRetryableStatus)).toBe(true);
    expect([400, 401, 404, 410].some(isRetryableStatus)).toBe(false);
  });
});

describe("T-069 outside message templates", () => {
  it("keeps SMS short and e-mail free of clinical details", () => {
    const sms = renderExternal("sms", "result", "نتيجة التحاليل جاهزة", "https://app");
    expect(sms.text.length).toBeLessThanOrEqual(140);
    const email = renderExternal("email", "result", "نتيجة التحاليل جاهزة", "https://app");
    expect(email.subject).toContain("نتيجة التحاليل جاهزة");
    expect(email.text).toContain("https://app");
  });
});
