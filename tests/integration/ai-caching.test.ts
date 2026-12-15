import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { recordQA } from "@/server/ai/services";
import { aiCircuit, buildCachedRequest } from "@/server/ai/provider";
import { makePatient } from "../support/factory";

// T-099: the fixed system prompt and the repeating patient record carry cache breakpoints, and the
// changing question comes after them, so repeated questions about one record reuse the cache.
describe("prompt caching (T-099)", () => {
  it("marks the system prompt and the context for caching, and keeps the question last", () => {
    const r = buildCachedRequest("SYSTEM", "RECORD", "QUESTION", [{ kind: "pdf", base64: "AAAA" }]);
    expect(r.system).toEqual([{ type: "text", text: "SYSTEM", cache_control: { type: "ephemeral" } }]);
    expect(r.content.map((c) => c.type)).toEqual(["document", "text", "text"]);
    expect(r.content[1]).toMatchObject({ text: "RECORD", cache_control: { type: "ephemeral" } });
    expect(r.content[2]).toEqual({ type: "text", text: "QUESTION" });
    expect(buildCachedRequest("S", undefined, "Q").content).toEqual([{ type: "text", text: "Q" }]);
  });

  describe("what is sent to the model", () => {
    const saved = { ...process.env };
    const bodies: { system: unknown; messages: { content: { text?: string; cache_control?: unknown }[] }[] }[] = [];
    let server: http.Server;
    beforeAll(async () => {
      // A stand-in for the model API that records each request and answers 400, so the call falls back.
      server = http.createServer((req, res) => {
        let raw = "";
        req.on("data", (c) => (raw += c));
        req.on("end", () => {
          bodies.push(JSON.parse(raw));
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "test" } }));
        });
      });
      await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
      process.env.AI_PROVIDER = "anthropic";
      process.env.ANTHROPIC_API_KEY = "test-key-not-real";
      process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      aiCircuit.recordSuccess();
    });
    afterAll(async () => {
      process.env = saved;
      aiCircuit.recordSuccess();
      await new Promise((r) => server.close(r));
    });

    it("sends the same cached prefix for two questions about one record", async () => {
      const { patient } = await makePatient({ allergies: ["Penicillin"] });
      await recordQA(patient.id, "Any allergies?");
      await recordQA(patient.id, "What medicines does she take?");
      expect(bodies).toHaveLength(2);
      const [a, b] = bodies;
      expect(a.system).toEqual(b.system);
      expect(JSON.stringify(a.system)).toContain('"cache_control":{"type":"ephemeral"}');
      const [ctxA, qA] = a.messages[0].content;
      const [ctxB, qB] = b.messages[0].content;
      expect(ctxA).toEqual(ctxB);
      expect(ctxA.cache_control).toEqual({ type: "ephemeral" });
      expect(ctxA.text).toContain("Penicillin");
      expect(qA.text).toContain("Any allergies?");
      expect(qB.text).toContain("What medicines");
      expect(qA.cache_control).toBeUndefined();
    }, 30_000);
  });
});
