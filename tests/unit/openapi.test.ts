import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { buildOpenApi } from "../../scripts/openapi";
import { ROUTE_ACCESS } from "@/lib/rbac";

function routeFilesForTest(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? routeFilesForTest(p) : n === "route.ts" ? [p] : [];
  });
}

describe("OpenAPI description", () => {
  let doc: Awaited<ReturnType<typeof buildOpenApi>>;
  beforeAll(async () => { doc = await buildOpenApi(); });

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

  it("describes the body of every route that validates one (schema.ts next to the route)", () => {
    const missing: string[] = [];
    for (const file of routeFilesForTest(join(process.cwd(), "src/app/api"))) {
      const src = readFileSync(file, "utf8");
      if (!/\w+\.(safe)?[pP]arse\(await req\.json\(\)/.test(src)) continue;
      const route = file.split("src/app/api")[1].replace(/\/route\.ts$/, "");
      const path = `/api${route.replace(/\[([^\]]+)\]/g, "{$1}")}`;
      for (const [m, op] of Object.entries(doc.paths[path] ?? {}) as [string, { requestBody?: { required: boolean } }][]) {
        const fn = src.slice(src.indexOf(`export const ${m.toUpperCase()} `));
        const end = fn.indexOf("\nexport const ", 1);
        if (/\w+\.(safe)?[pP]arse\(await req\.json\(\)/.test(end > 0 ? fn.slice(0, end) : fn) && !op.requestBody?.required) missing.push(`${m.toUpperCase()} ${path}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("marks only public routes as needing no sign-in", () => {
    for (const ops of Object.values(doc.paths)) {
      for (const op of Object.values(ops) as { security: unknown[]; "x-access": string[] }[]) {
        expect(op.security.length === 0).toBe(op["x-access"].includes("public"));
      }
    }
  });
});
