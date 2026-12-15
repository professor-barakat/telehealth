// T-141: health check for the load balancer and uptime monitor. No sign-in and no details beyond
// whether the database answers: 200 when it does, 503 when it doesn't.
import { connection } from "next/server";
import { checkHealth } from "@/server/health";

export async function GET() {
  await connection(); // run on every request: a prerendered answer would say "ok" forever
  const h = await checkHealth();
  return Response.json(
    { status: h.ok ? "ok" : "down", checks: { database: h.database } },
    { status: h.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
