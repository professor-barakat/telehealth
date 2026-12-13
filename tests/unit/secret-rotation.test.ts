import { afterEach, describe, expect, it } from "vitest";
import { signSession, verifySession } from "@/lib/session-token";
import { rxSignatureMatches, signRx, type RxContent } from "@/lib/erx-sign";

const saved = { ...process.env };
afterEach(() => {
  for (const k of ["SESSION_SECRET", "SESSION_SECRET_PREVIOUS", "RX_SIGNING_SECRET", "RX_SIGNING_SECRET_PREVIOUS"]) {
    if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
});

const OLD = "old-secret-old-secret-old-secret-0001";
const NEW = "new-secret-new-secret-new-secret-0002";

describe("secret rotation (T-131)", () => {
  it("keeps sessions signed with the previous secret working only while it is listed", async () => {
    process.env.SESSION_SECRET = OLD;
    const token = await signSession({ uid: "u1", role: "patient", name: "A", sv: 0 });
    process.env.SESSION_SECRET = NEW;
    expect(await verifySession(token)).toBeNull();
    process.env.SESSION_SECRET_PREVIOUS = OLD;
    expect((await verifySession(token))?.uid).toBe("u1");
    delete process.env.SESSION_SECRET_PREVIOUS;
    expect(await verifySession(token)).toBeNull();
    // new sessions always use the current secret
    process.env.SESSION_SECRET_PREVIOUS = OLD;
    const fresh = await signSession({ uid: "u2", role: "doctor", name: "B", sv: 0 });
    delete process.env.SESSION_SECRET_PREVIOUS;
    expect((await verifySession(fresh))?.uid).toBe("u2");
  });

  it("keeps old prescriptions verifiable after the signing secret changes", () => {
    const rx: RxContent = { number: "RX-2026-ABCDEFGH", patientId: "p", doctorId: "d", issuedAt: "2026-01-01T00:00:00.000Z", items: [{ medication: "Amoxicillin", dosage: "500 mg", frequency: "TID", timesPerDay: 3, durationDays: 7 }] };
    process.env.RX_SIGNING_SECRET = OLD;
    const sig = signRx(rx);
    process.env.RX_SIGNING_SECRET = NEW;
    expect(rxSignatureMatches(rx, sig)).toBe(false);
    process.env.RX_SIGNING_SECRET_PREVIOUS = `short,${OLD}`;
    expect(rxSignatureMatches(rx, sig)).toBe(true);
    expect(rxSignatureMatches({ ...rx, items: [{ ...rx.items[0], durationDays: 70 }] }, sig)).toBe(false);
  });
});
