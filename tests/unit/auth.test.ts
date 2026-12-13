import { describe, expect, it } from "vitest";
import { signSession, verifySession, homeForRole } from "@/lib/session-token";
import { hashPassword, verifyPassword } from "@/server/password";

describe("session token", () => {
  it("round-trips a signed session", async () => {
    const token = await signSession({ uid: "u1", role: "doctor", name: "Dr A" });
    const p = await verifySession(token);
    expect(p?.uid).toBe("u1");
    expect(p?.role).toBe("doctor");
  });
  it("rejects a tampered payload", async () => {
    const token = await signSession({ uid: "u1", role: "patient", name: "P" });
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ uid: "u1", role: "admin", name: "P", exp: 9e9 })).toString("base64url");
    expect(await verifySession(`${forged}.${sig}`)).toBeNull();
    const flipped = (sig[0] === "x" ? "y" : "x") + sig.slice(1);
    expect(await verifySession(`${body}.${flipped}`)).toBeNull();
    expect(await verifySession(undefined)).toBeNull();
  });
  it("sends each role to its own home", () => {
    expect(homeForRole("patient")).toBe("/patient/dashboard");
    expect(homeForRole("admin")).toBe("/admin/dashboard");
  });
});

describe("password hashing", () => {
  it("verifies the right password only", () => {
    const h = hashPassword("Secret#123");
    expect(verifyPassword("Secret#123", h)).toBe(true);
    expect(verifyPassword("secret#123", h)).toBe(false);
    expect(verifyPassword("x", "bad-format")).toBe(false);
  });
  it("salts each hash", () => {
    expect(hashPassword("a")).not.toBe(hashPassword("a"));
  });
});
