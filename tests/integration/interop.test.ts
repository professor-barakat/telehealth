import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { db } from "@/server/db";
import { patientEverything } from "@/server/fhir";
import { hl7ToRows } from "@/lib/migration/hl7";
import { createPreviewBatch } from "@/server/migration/pipeline";

describe("FHIR export (T-089)", () => {
  it("exports a seeded patient's whole record", async () => {
    const order = await db.labOrder.findUniqueOrThrow({ where: { number: "LAB-DEMO-0001" } });
    const resources = await patientEverything(order.patientId);
    const types = new Set(resources.map((r) => r.resourceType));
    for (const t of ["Patient", "Observation", "Encounter", "ServiceRequest", "Practitioner"]) expect(types).toContain(t);
    expect(resources[0]).toMatchObject({ resourceType: "Patient", id: order.patientId });
    // every reference points at a resource inside the bundle
    const ids = new Set(resources.map((r) => `${r.resourceType}/${r.id}`));
    const refs = JSON.stringify(resources).match(/"reference":"([^"]+)"/g)!.map((m) => m.slice(13, -1));
    for (const ref of refs) expect(ids).toContain(ref);
  });
});

describe("HL7 import (T-056 + T-022)", () => {
  it("matches the seeded pilot patients and converts SI units", async () => {
    const admin = await db.user.findFirstOrThrow({ where: { role: "admin" } });
    const hospital = await db.hospital.findFirstOrThrow({ where: { type: "hospital" } });
    const rows = hl7ToRows(readFileSync("sample-data/migration/lab-results.hl7", "utf8"));
    const { preview } = await createPreviewBatch({ hospitalId: hospital.id, sourceType: "hl7", fileName: "lab-results.hl7", rows, userId: admin.id });
    const obs = preview.filter((r) => r.kind === "observation");
    const chol = obs.find((r) => r.record?.kind === "observation" && r.record.loinc === "2093-3")!;
    expect(chol.record).toMatchObject({ unit: "mg/dL", value: 201.08 });
    expect(chol.messages.join(" ")).toMatch(/اتحولت الوحدة/);
    const glucose = obs.find((r) => r.record?.kind === "observation" && r.record.loinc === "1558-6")!;
    expect(glucose.record).toMatchObject({ unit: "mg/dL", value: 109.9 });
    expect(preview.find((r) => r.raw.segment === "OBX-4")!.status).toBe("rejected");
  });
});
