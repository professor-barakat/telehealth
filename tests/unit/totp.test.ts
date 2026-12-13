import { describe, it, expect } from "vitest";
import { base32Decode, base32Encode, hotp, totp, verifyTotp, newTotpSecret, otpauthUrl } from "@/lib/totp";
import { afterFailedLogin, isLocked, MAX_FAILED_LOGINS } from "@/lib/lockout";
import { signSession, signTicket, verifySession, verifyTicket } from "@/lib/session-token";

// RFC 6238 appendix B, SHA-1, secret "12345678901234567890" (last 6 of the 8-digit values).
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("TOTP (RFC 6238)", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("time %i gives %s", (t, code) => {
    expect(totp(RFC_SECRET, t * 1000)).toBe(code);
  });

  it("matches the RFC 4226 HOTP vectors", () => {
    const key = Buffer.from("12345678901234567890");
    expect([0, 1, 2, 9].map((c) => hotp(key, c))).toEqual(["755224", "287082", "359152", "520489"]);
  });

  it("round-trips base32 and makes 160-bit secrets", () => {
    const s = newTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(s))).toBe(s);
  });

  it("accepts one step of clock drift and nothing beyond", () => {
    const now = 1_700_000_000_000;
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, now - 30_000), now)).toBe(true);
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, now + 30_000), now)).toBe(true);
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, now - 90_000), now)).toBe(false);
    expect(verifyTotp(RFC_SECRET, "12345", now)).toBe(false);
  });

  it("builds an otpauth link for authenticator apps", () => {
    expect(otpauthUrl("ABC", "a@b.c")).toBe("otpauth://totp/Telehealth:a%40b.c?secret=ABC&issuer=Telehealth&algorithm=SHA1&digits=6&period=30");
  });
});

describe("lockout", () => {
  it("locks after the fifth failure for 15 minutes", () => {
    const now = new Date("2026-12-13T10:00:00Z");
    let s = { failedLogins: 0, lockedUntil: null as Date | null };
    for (let i = 1; i < MAX_FAILED_LOGINS; i++) {
      s = afterFailedLogin(s.failedLogins, now);
      expect(s.lockedUntil).toBeNull();
    }
    s = afterFailedLogin(s.failedLogins, now);
    expect(s.lockedUntil?.toISOString()).toBe("2026-12-13T10:15:00.000Z");
    expect(isLocked(s.lockedUntil, new Date("2026-12-13T10:14:59Z"))).toBe(true);
    expect(isLocked(s.lockedUntil, new Date("2026-12-13T10:15:01Z"))).toBe(false);
  });
});

describe("tickets", () => {
  it("are not sessions, and sessions are not tickets", async () => {
    const ticket = await signTicket("mfa", "u1", 60);
    expect((await verifyTicket("mfa", ticket))?.uid).toBe("u1");
    expect(await verifyTicket("reset", ticket)).toBeNull();
    expect(await verifySession(ticket)).toBeNull();
    const session = await signSession({ uid: "u1", role: "patient", name: "x" });
    expect(await verifyTicket("mfa", session)).toBeNull();
  });
});
