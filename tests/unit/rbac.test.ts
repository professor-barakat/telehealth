import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { ROUTE_ACCESS } from "@/lib/rbac";

// T-033: the RBAC table must match what every route file actually enforces.
const API = join(process.cwd(), "src/app/api");

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return routeFiles(p);
    return n === "route.ts" ? [p] : [];
  });
}

function accessOf(src: string): string[] {
  const roles = new Set<string>();
  for (const m of src.matchAll(/requireUser\(([^)]*)\)/g)) {
    const args = [...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]);
    if (args.length) args.forEach((a) => roles.add(a));
    else roles.add("any");
  }
  if (src.includes("requirePatient(")) roles.add("patient");
  if (src.includes("requireDoctor(")) roles.add("doctor");
  for (const m of src.matchAll(/requireApiKey\(req, "([^"]+)"/g)) roles.add(`key:${m[1]}`);
  if (src.includes("CRON_SECRET")) roles.add("cron");
  if (src.includes("METRICS_TOKEN")) roles.add("metrics");
  if (src.includes("getCurrentUser") && !roles.size) roles.add("any");
  if (!roles.size) roles.add("public");
  return [...roles].sort();
}

const PUBLIC_ALLOWED = ["/health", "/auth/login", "/auth/logout", "/auth/mfa", "/auth/otp/request", "/auth/otp/verify", "/auth/register", "/files/[token]", "/fhir/metadata", "/payments/callback/fake", "/payments/callback/fawry", "/payments/callback/paymob", "/rx/verify/[number]", "/v1/auth/token"];

describe("RBAC matrix", () => {
  const files = routeFiles(API);
  const actual = Object.fromEntries(files.map((f) => [f.slice(API.length).replace(/\/route\.ts$/, ""), accessOf(readFileSync(f, "utf8"))]));

  it("lists every route, and only real routes", () => {
    expect(Object.keys(ROUTE_ACCESS).sort()).toEqual(Object.keys(actual).sort());
  });

  it("matches what each route enforces", () => {
    for (const [route, access] of Object.entries(actual)) expect([route, access]).toEqual([route, [...ROUTE_ACCESS[route]].sort()]);
  });

  it("has no unguarded route outside the public list", () => {
    const open = Object.entries(actual).filter(([, a]) => a.includes("public")).map(([r]) => r).sort();
    expect(open).toEqual([...PUBLIC_ALLOWED].sort());
  });

  it("never lets admins into clinical routes", () => {
    const clinical = Object.keys(actual).filter((r) => /^\/(soap|prescriptions|consultations|doctor|chat|triage|intake|observations|patients|fhir\/Patient|documents|lab-orders)/.test(r));
    for (const r of clinical) expect([r, actual[r].includes("admin")]).toEqual([r, false]);
  });
});
