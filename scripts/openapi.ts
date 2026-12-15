// T-137: builds docs/openapi.json from the route files and the access table in src/lib/rbac.ts.
// `npm run openapi` writes it; tests/unit/openapi.test.ts fails when it is out of date.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { ROUTE_ACCESS, type Access } from "../src/lib/rbac";

const API = join(process.cwd(), "src/app/api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

function routeFiles(dir: string): string[] {
  return readdirSync(dir).sort().flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return routeFiles(p);
    return n === "route.ts" ? [p] : [];
  });
}

/** The first comment block in a route file, which says what the route is for. */
function description(src: string): string | undefined {
  const lines = src.split("\n");
  const start = lines.findIndex((l) => /^\s*(\/\/|\/\*\*?|\*)/.test(l));
  if (start < 0) return undefined;
  const out: string[] = [];
  for (const l of lines.slice(start)) {
    if (!/^\s*(\/\/|\/\*\*?|\*)/.test(l)) break;
    const t = l.replace(/^\s*(\/\/+|\/\*\*?|\*\/|\*)\s?/, "").replace(/\*\/\s*$/, "").trim();
    if (t) out.push(t);
  }
  return out.join(" ") || undefined;
}

function security(access: Access[]) {
  if (access.includes("public")) return [];
  const s: Record<string, string[]>[] = [];
  if (access.some((a) => !a.startsWith("key:") && a !== "cron" && a !== "metrics")) s.push({ session: [] }, { bearer: [] });
  if (access.some((a) => a.startsWith("key:"))) s.push({ partnerKey: [] });
  if (access.includes("cron")) s.push({ cronSecret: [] });
  if (access.includes("metrics")) s.push({ metricsToken: [] });
  return s;
}

type Bodies = Partial<Record<(typeof METHODS)[number], z.ZodType>>;

/** The JSON Schema of a request body, as the client sends it (before defaults and transforms). */
function bodySchema(schema: z.ZodType) {
  const json = z.toJSONSchema(schema, { io: "input", unrepresentable: "any", target: "draft-2020-12" }) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

/** Each route's request bodies live in a schema.ts next to it (T-137), so they can be read without the server. */
async function loadBodies(file: string): Promise<Bodies> {
  const schemaFile = join(dirname(file), "schema.ts");
  if (!existsSync(schemaFile)) return {};
  const mod = (await import(pathToFileURL(schemaFile).href)) as { bodies?: Bodies };
  return mod.bodies ?? {};
}

export async function buildOpenApi() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const file of routeFiles(API)) {
    const route = file.slice(API.length).replace(/\/route\.ts$/, "");
    const src = readFileSync(file, "utf8");
    const methods = METHODS.filter((m) => new RegExp(`export (const|async function) ${m}\\b`).test(src));
    const access = ROUTE_ACCESS[route] ?? ["public"];
    const params = [...route.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
    const path = `/api${route.replace(/\[([^\]]+)\]/g, "{$1}")}`;
    const tag = route.split("/")[1];
    const about = description(src);
    const bodies = await loadBodies(file);
    paths[path] = Object.fromEntries(methods.map((m) => {
      const responses: Record<string, { description: string }> = { "200": { description: "OK" } };
      if (m !== "GET" && m !== "DELETE") responses["400"] = { description: "The body failed validation; `details` lists the problems" };
      if (!access.includes("public")) {
        responses["401"] = { description: "Not signed in, or a missing or wrong key" };
        responses["403"] = { description: "Signed in, but this role or record is not allowed" };
      }
      if (params.length) responses["404"] = { description: "Not found" };
      responses["429"] = { description: "Too many requests; see Retry-After" };
      return [m.toLowerCase(), {
        tags: [tag],
        operationId: `${m.toLowerCase()}${route.replace(/\[([^\]]+)\]/g, "By-$1").split(/[/-]/).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("")}`,
        ...(about ? { description: about } : {}),
        "x-access": access,
        security: security(access),
        parameters: params.map((p) => ({ name: p, in: "path", required: true, schema: { type: "string" } })),
        ...(bodies[m]
          ? { requestBody: { required: true, content: { "application/json": { schema: bodySchema(bodies[m]!) } } } }
          : m === "GET" || m === "DELETE" ? {} : { requestBody: { required: false, content: { "application/json": { schema: { type: "object" } } } } }),
        responses,
      }];
    }));
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "Telehealth platform API",
      version: "1",
      description: "Generated from the route files by scripts/openapi.ts. Every answer is JSON; errors are {\"error\": string, \"details\"?: unknown}. Mobile apps call the same routes under /api/v1 with a Bearer token (docs/mobile-api.md). Partners use an API key (docs/messaging.md). x-access lists the roles a route allows (docs/rbac.md).",
    },
    servers: [{ url: "/" }],
    components: {
      securitySchemes: {
        session: { type: "apiKey", in: "cookie", name: "th_session", description: "Web sign-in" },
        bearer: { type: "http", scheme: "bearer", description: "Mobile token from POST /api/v1/auth/token" },
        partnerKey: { type: "apiKey", in: "header", name: "x-api-key", description: "Partner API key with the scope in x-access" },
        cronSecret: { type: "http", scheme: "bearer", description: "CRON_SECRET, for the scheduler only" },
        metricsToken: { type: "http", scheme: "bearer", description: "METRICS_TOKEN, for Prometheus only" },
      },
    },
    paths,
  };
}

if (process.argv[1]?.endsWith("openapi.ts")) {
  void buildOpenApi().then((doc) => {
    writeFileSync(join(process.cwd(), "docs/openapi.json"), JSON.stringify(doc, null, 2) + "\n");
    console.log(`docs/openapi.json: ${Object.keys(doc.paths).length} paths`);
  });
}
