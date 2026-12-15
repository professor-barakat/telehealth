// T-090: merge one patient record into another.
import { handle, ok, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { mergePatients } from "@/server/mpi";
import { Body } from "./schema";

export const POST = handle(async (req: Request) => {
  const admin = await requireUser("admin");
  const b = Body.parse(await req.json());
  return ok(await mergePatients(b.survivorId, b.mergedId, admin.id, b.reason, clientIp(req)));
});
