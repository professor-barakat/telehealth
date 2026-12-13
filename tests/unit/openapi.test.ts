import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildOpenApi } from "../../scripts/openapi";
import { ROUTE_ACCESS } from "@/lib/rbac";

describe("OpenAPI description", () => {
  const doc = buildOpenApi();

  it("matches docs/openapi.json (run `npm run openapi` after changing a route)", () => {
    const saved = JSON.parse(readFileSync(join(process.cwd(), "docs/openapi.json"), "utf8"));
    expect(saved).toEqual(JSON.parse(JSON.stringify(doc)));
  });

  it("covers every route in the access table", () => {
    const paths = Object.keys(doc.paths).map((p) => p.replace(/^\/api/, "").replace(/\{([^}]+)\}/g, "[$1]"));
    expect(paths.sort()).toEqual(Object.keys(ROUTE_ACCESS).sort());
  });

  it("gives every operation a unique id, its access and its path parameters", () => {
    const ids = new Set<string>();
    for (const [path, ops] of Object.entries(doc.paths)) {
      const names = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
      for (const op of Object.values(ops) as { operationId: string; parameters: { name: string }[]; "x-access": string[] }[]) {
        expect(ids.has(op.operationId)).toBe(false);
        ids.add(op.operationId);
        expect(op["x-access"].length).toBeGreaterThan(0);
        expect(op.parameters.map((p) => p.name)).toEqual(names);
      }
    }
    expect(ids.size).toBeGreaterThan(100);
  });

  it("marks only public routes as needing no sign-in", () => {
    for (const ops of Object.values(doc.paths)) {
      for (const op of Object.values(ops) as { security: unknown[]; "x-access": string[] }[]) {
        expect(op.security.length === 0).toBe(op["x-access"].includes("public"));
      }
    }
  });
});
