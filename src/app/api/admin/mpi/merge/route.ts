// T-090: merge one patient record into another.
import { z } from "zod";
import { handle, ok, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { mergePatients } from "@/server/mpi";

const Body = z.object({ survivorId: z.string().min(1), mergedId: z.string().min(1), reason: z.string().trim().min(5).max(500) });

export const POST = handle(async (req: Request) => {
  const admin = await requireUser("admin");
  const b = Body.parse(await req.json());
  return ok(await mergePatients(b.survivorId, b.mergedId, admin.id, b.reason, clientIp(req)));
});
