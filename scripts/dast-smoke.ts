// T-074: a small dynamic scan against a running build (CI starts `next start` first).
// 1. Every route that needs a sign-in answers 401/403 (never 200, never 500) to an anonymous call
//    and to a forged Bearer token.  2. Security headers are present.  3. Partner and cron routes
//    refuse calls without their key.
import { ROUTE_ACCESS } from "../src/lib/rbac";

const base = process.argv[2] ?? "http://localhost:3000";
const fail: string[] = [];
const path = (r: string) => `/api${r.replace(/\[[^\]]+\]/g, "x0000000000000000000000x")}`;
const forged = "eyJ1aWQiOiJhZG1pbiIsInJvbGUiOiJhZG1pbiIsIm5hbWUiOiJ4IiwiZXhwIjo5OTk5OTk5OTk5fQ.AAAA";

async function call(url: string, method: string, headers: Record<string, string> = {}) {
  const res = await fetch(base + url, { method, headers: { "content-type": "application/json", ...headers }, body: method === "GET" ? undefined : "{}", redirect: "manual" });
  return res.status;
}

async function main() {
  for (const [route, access] of Object.entries(ROUTE_ACCESS)) {
    if (access.includes("public")) continue;
    for (const method of ["GET", "POST"]) {
      for (const [label, h] of [["anonymous", {}], ["forged token", { authorization: `Bearer ${forged}` }]] as const) {
        const s = await call(path(route), method, h);
        // 405 = the route has no such method; 400 only where Zod parses the body before sign-in can't happen
        if (![401, 403, 405].includes(s)) fail.push(`${method} ${route} (${label}) → ${s}`);
      }
    }
  }

  const page = await fetch(base + "/login");
  for (const h of ["x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy"]) {
    if (!page.headers.get(h)) fail.push(`missing header ${h} on /login`);
  }
  const v1 = await fetch(base + "/api/v1/auth/me");
  if (v1.headers.get("api-version") !== "1") fail.push("missing API-Version on /api/v1");

  for (const f of fail) console.log(`FAIL ${f}`);
  console.log(fail.length ? `${fail.length} problem(s).` : `dynamic scan: ok (${Object.keys(ROUTE_ACCESS).length} routes)`);
  process.exit(fail.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
