import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { triageSymptoms } from "@/server/ai/services";
import { aiCircuit } from "@/server/ai/provider";
import { makePatient } from "../support/factory";

// T-001 + T-117: when the outside model can't be reached, the rule-based fallback answers,
// the circuit opens after repeated failures, and every output records the prompt version.
const saved = { ...process.env };

describe("AI gateway fallback", () => {
  beforeAll(() => {
    process.env.AI_PROVIDER = "anthropic";
    process.env.ANTHROPIC_API_KEY = "test-key-not-real";
    process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:9"; // nothing listens here
  });
  afterAll(() => {
    process.env = saved;
    aiCircuit.recordSuccess();
  });

  it("answers from the fallback and records it", async () => {
    const { patient } = await makePatient();
    const { data, output } = await triageSymptoms(patient.id, "عندي ألم في صدري وضيق نفس", { age: 50, gender: "male" });
    expect(data.urgency).toBe("emergency");
    expect(output.fallbackUsed).toBe(true);
    expect(output.model).toBe("rule-based-fallback-v1");
    expect(output.promptVersion).toMatch(/^symptom_triage@[0-9a-f]{12}$/);
    const stored = await db.aIOutput.findUniqueOrThrow({ where: { id: output.id } });
    expect(stored.status).toBe("completed");
  }, 30_000);

  it("opens the circuit after repeated failures", async () => {
    const { patient } = await makePatient();
    for (let i = 0; i < 3 && aiCircuit.state === "closed"; i++) {
      await triageSymptoms(patient.id, "صداع خفيف من يومين", { age: 30, gender: "female" });
    }
    expect(aiCircuit.state).toBe("open");
    const started = Date.now();
    const { output } = await triageSymptoms(patient.id, "صداع خفيف", { age: 30, gender: "female" });
    expect(output.fallbackUsed).toBe(true);
    expect(Date.now() - started).toBeLessThan(1000); // no network call while open
  }, 60_000);
});
