import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { listLabs } from "@/server/labs";

// Labs with their price list and home-visit coverage, for patients choosing where to do their tests.
export const GET = handle(async (req: Request) => {
  await requireUser("patient", "doctor");
  const q = new URL(req.url).searchParams;
  return ok(await listLabs({ area: q.get("area") ?? undefined, home: q.get("home") === "1" }));
});
